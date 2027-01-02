"""Rider endpoints (S3-07.1, S3-08.1) and the admin side (S3-19.1).

Sign-up is open to a signed-in customer (who becomes the rider); the rest
is for the rider's own record. Admin routes are for admins only, and every
view of a private photo is audited.
"""

from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Account
from accounts.permissions import IsAdmin, IsRider, account_of
from audit.log import record
from catalog.models import Area
from core.idempotency import IDEMPOTENCY_PARAMETER, idempotent
from core.private_files import private_file
from places.fields import PlaceField, label_of
from settings_store.cache import get_setting

from .models import Rider
from .services import (
    ADMIN_STATUSES,
    PHOTO_FIELDS,
    RiderError,
    approve_rider,
    delete_photo,
    finish_orientation,
    go_offline,
    go_online,
    record_photo_view,
    save_photo,
    set_rider_status,
    sign_up,
    submit_sign_up,
)

STATUS_FOR = {
    "already_a_rider": status.HTTP_409_CONFLICT,
    "invalid_photo": status.HTTP_400_BAD_REQUEST,
    "photo_too_large": status.HTTP_400_BAD_REQUEST,
    "not_ready": status.HTTP_409_CONFLICT,
    "not_approved": status.HTTP_409_CONFLICT,
    "busy": status.HTTP_409_CONFLICT,
    "no_photo": status.HTTP_404_NOT_FOUND,
}


class RiderSerializer(serializers.ModelSerializer):
    """The rider's own record. The photos themselves are never returned."""

    area_name = serializers.CharField(source="area.name", read_only=True)
    has_license = serializers.SerializerMethodField()
    has_selfie = serializers.SerializerMethodField()
    orientation_done = serializers.SerializerMethodField()
    orientation_url = serializers.SerializerMethodField()
    place_label = serializers.SerializerMethodField()
    # UI37-3 / UI38-3: the rider_cash_alert setting (0.00 = off), read-only.
    cash_alert = serializers.SerializerMethodField()

    class Meta:
        model = Rider
        fields = [
            "id",
            "name",
            "place",
            "place_label",
            "area",
            "area_name",
            "status",
            "online",
            "cash_on_hand",
            "has_license",
            "has_selfie",
            "orientation_done",
            "orientation_url",
            "cash_alert",
            "docs_changed_at",
            "submitted_at",
        ]
        read_only_fields = ["docs_changed_at", "submitted_at"]

    def get_cash_alert(self, rider) -> str:
        from decimal import Decimal

        return f"{Decimal(str(get_setting('rider_cash_alert') or 0)):.2f}"

    def get_place_label(self, rider) -> str:
        return label_of(rider.place)

    def get_has_license(self, rider) -> bool:
        return bool(rider.license_photo)

    def get_has_selfie(self, rider) -> bool:
        return bool(rider.selfie)

    def get_orientation_done(self, rider) -> bool:
        return rider.orientation_done_at is not None

    def get_orientation_url(self, rider) -> str:
        return str(get_setting("rider_orientation_url"))


class RiderMeSerializer(RiderSerializer):
    """UI56: the rider's own record plus why it was disabled or paused."""

    status_reason = serializers.SerializerMethodField()

    class Meta(RiderSerializer.Meta):
        # UI58: and until when a pause lasts (empty = until restored).
        fields = [*RiderSerializer.Meta.fields, "status_reason", "paused_until"]

    def get_status_reason(self, rider) -> str:
        if rider.status not in (Rider.Status.DISABLED, Rider.Status.PAUSED):
            return ""
        from audit.models import AuditLog

        last = (
            AuditLog.objects.filter(
                what="rider.status_changed",
                target_type="riders.rider",
                target_id=str(rider.pk),
            )
            .order_by("-pk")
            .first()
        )
        return (last.after or {}).get("reason", "") if last else ""


class AdminRiderSerializer(RiderSerializer):
    mobile = serializers.CharField(source="user.account.mobile", read_only=True)
    # UI15-7: where the rider lives, for the Riders page filter.
    city_code = serializers.SerializerMethodField()
    province_code = serializers.SerializerMethodField()

    class Meta(RiderSerializer.Meta):
        fields = [
            *RiderSerializer.Meta.fields,
            "mobile",
            "created_at",
            "paused_until",
            "city_code",
            "province_code",
        ]

    def get_city_code(self, rider) -> str | None:
        return rider.place.city_id if rider.place else None

    def get_province_code(self, rider) -> str | None:
        return rider.place.city.province_id if rider.place else None


class AdminRiderRowSerializer(AdminRiderSerializer):
    """UI37-2: one row of the Riders list, with today's work and flags."""

    last_seen_at = serializers.DateTimeField(source="location_at", allow_null=True)
    delivered_today = serializers.IntegerField()
    rating = serializers.FloatField(allow_null=True)
    ratings = serializers.IntegerField()
    cash_high = serializers.BooleanField()
    not_seen = serializers.BooleanField()

    class Meta(AdminRiderSerializer.Meta):
        fields = [
            *AdminRiderSerializer.Meta.fields,
            "last_seen_at",
            "delivered_today",
            "rating",
            "ratings",
            "cash_high",
            "not_seen",
        ]


# UI37-2: an approved rider with no location for this long is "not seen".
NOT_SEEN_DAYS = 7


def with_work(riders):
    """Annotate today's deliveries and the 30-day rating with subqueries, so
    the list stays a fixed number of queries however many riders."""
    from datetime import timedelta

    from django.db.models import Avg, Count, IntegerField, OuterRef, Subquery
    from django.db.models.functions import Coalesce
    from django.utils import timezone

    from orders.models import Order
    from reviews.models import Review

    now = timezone.localtime()
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    today = (
        Order.objects.filter(
            rider=OuterRef("pk"),
            status=Order.Status.DELIVERED,
            created_at__gte=midnight,
        )
        .order_by()
        .values("rider")
        .annotate(n=Count("pk"))
        .values("n")
    )
    reviews = Review.objects.filter(
        order__rider=OuterRef("pk"),
        hidden=False,
        rider_rating__isnull=False,
        created_at__gte=now - timedelta(days=30),
    ).order_by()
    return riders.annotate(
        delivered_today=Coalesce(Subquery(today, output_field=IntegerField()), 0),
        rating=Subquery(
            reviews.values("order__rider").annotate(a=Avg("rider_rating")).values("a")
        ),
        ratings=Coalesce(
            Subquery(
                reviews.values("order__rider").annotate(n=Count("pk")).values("n"),
                output_field=IntegerField(),
            ),
            0,
        ),
    )


def flag_rows(riders) -> list:
    from datetime import timedelta
    from decimal import Decimal

    from django.utils import timezone

    alert = Decimal(str(get_setting("rider_cash_alert") or 0))
    stale = timezone.now() - timedelta(days=NOT_SEEN_DAYS)
    for rider in riders:
        rider.cash_high = bool(alert) and rider.cash_on_hand >= alert
        # Online right now counts as seen, even before the first location.
        rider.not_seen = (
            rider.status == Rider.Status.APPROVED
            and not rider.online
            and (rider.location_at is None or rider.location_at < stale)
        )
        if rider.rating is not None:
            rider.rating = round(float(rider.rating), 1)
    return riders


class AdminRiderDetailSerializer(AdminRiderSerializer):
    lat = serializers.SerializerMethodField()
    lng = serializers.SerializerMethodField()

    class Meta(AdminRiderSerializer.Meta):
        fields = [
            *AdminRiderSerializer.Meta.fields,
            "approved_at",
            "location_at",
            "lat",
            "lng",
        ]

    def get_lat(self, rider) -> float | None:
        return rider.location.y if rider.location else None

    def get_lng(self, rider) -> float | None:
        return rider.location.x if rider.location else None


class SignUpSerializer(serializers.Serializer):
    area = serializers.PrimaryKeyRelatedField(queryset=Area.objects.filter(active=True))
    # R0: customers see the rider's name.
    name = serializers.CharField(max_length=120, min_length=2, trim_whitespace=True)
    # UI15-3: where the rider lives (PSGC barangay), optional.
    place = PlaceField()


class PhotoSerializer(serializers.Serializer):
    photo = serializers.FileField()


class OnlineSerializer(serializers.Serializer):
    cash_on_hand = serializers.DecimalField(
        max_digits=10, decimal_places=2, min_value=0
    )


class RiderStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[(s, s) for s in ADMIN_STATUSES])
    reason = serializers.CharField(max_length=300)
    # UI10-4: how long a pause lasts; omitted or "none" = until restored.
    hold = serializers.ChoiceField(
        choices=["30m", "1h", "2h", "eod", "none"], required=False
    )


def refused(error: RiderError) -> Response:
    return Response(
        {"code": error.code, "detail": str(error)}, status=STATUS_FOR[error.code]
    )


def own_rider(user) -> Rider:
    rider = Rider.objects.select_related("area").filter(user=user).first()
    if rider is None:
        raise Http404("You have not signed up as a rider.")
    return rider


class CanSignUp(BasePermission):
    def has_permission(self, request, view) -> bool:
        account = account_of(request.user)
        return (
            account is not None
            and account.status == Account.Status.ACTIVE
            and account.role in (Account.Role.CUSTOMER, Account.Role.RIDER)
        )


class SignUpView(APIView):
    permission_classes = [CanSignUp]

    @extend_schema(
        operation_id="riderSignUp",
        request=SignUpSerializer,
        responses={201: RiderSerializer},
    )
    def post(self, request):
        body = SignUpSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            rider = sign_up(
                account_of(request.user),
                body.validated_data["area"],
                body.validated_data["name"],
                place=body.validated_data.get("place"),
            )
        except RiderError as error:
            return refused(error)
        return Response(RiderSerializer(rider).data, status=status.HTTP_201_CREATED)


class MeView(APIView):
    permission_classes = [IsRider]

    @extend_schema(operation_id="getRiderMe", responses={200: RiderMeSerializer})
    def get(self, request):
        return Response(RiderMeSerializer(own_rider(request.user)).data)


class PhotoView(APIView):
    """The rider's own license or selfie. UI78: view, replace and delete; a
    change by an approved rider sends the account back to review."""

    permission_classes = [IsRider]
    parser_classes = [MultiPartParser]

    def _kind(self, kind: str) -> str:
        if kind not in PHOTO_FIELDS:
            raise Http404("Unknown photo.")
        return kind

    @extend_schema(
        operation_id="riderOwnPhoto",
        responses={(200, "image/*"): OpenApiResponse(description="The photo")},
    )
    def get(self, request, kind: str):
        kind = self._kind(kind)
        rider = own_rider(request.user)
        photo = getattr(rider, PHOTO_FIELDS[kind])
        if not photo:
            raise Http404("No photo yet.")
        record(who=request.user, what=f"rider.{kind}_viewed", target=rider)
        return private_file(photo)

    @extend_schema(
        operation_id="uploadRiderPhoto",
        request={"multipart/form-data": PhotoSerializer},
        responses={200: RiderSerializer},
    )
    def post(self, request, kind: str):
        kind = self._kind(kind)
        rider = own_rider(request.user)
        body = PhotoSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            rider = save_photo(rider, kind, body.validated_data["photo"])
        except RiderError as error:
            return refused(error)
        return Response(RiderSerializer(rider).data)

    @extend_schema(
        operation_id="deleteRiderPhoto",
        request=None,
        responses={
            200: RiderSerializer,
            404: OpenApiResponse(description="No photo"),
            409: OpenApiResponse(description="Busy with a delivery"),
        },
    )
    def delete(self, request, kind: str):
        kind = self._kind(kind)
        try:
            rider = delete_photo(own_rider(request.user), kind)
        except RiderError as error:
            return refused(error)
        return Response(RiderSerializer(rider).data)


class OrientationView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="finishRiderOrientation",
        request=None,
        responses={200: RiderSerializer},
    )
    def post(self, request):
        return Response(
            RiderSerializer(finish_orientation(own_rider(request.user))).data
        )


class SubmitView(APIView):
    """UI87-5: send the finished sign-up to Openow for review."""

    permission_classes = [IsRider]

    @extend_schema(
        operation_id="submitRiderSignUp",
        request=None,
        responses={200: RiderSerializer},
    )
    def post(self, request):
        try:
            rider = submit_sign_up(own_rider(request.user))
        except RiderError as error:
            return refused(error)
        return Response(RiderSerializer(rider).data)


class OnlineView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderGoOnline",
        request=OnlineSerializer,
        responses={
            200: RiderSerializer,
            409: OpenApiResponse(description="Not approved"),
        },
    )
    def post(self, request):
        body = OnlineSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            rider = go_online(
                own_rider(request.user), body.validated_data["cash_on_hand"]
            )
        except RiderError as error:
            return refused(error)
        return Response(RiderSerializer(rider).data)


class OfflineView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderGoOffline", request=None, responses={200: RiderSerializer}
    )
    def post(self, request):
        return Response(RiderSerializer(go_offline(own_rider(request.user))).data)


def admin_riders():
    return Rider.objects.select_related("area", "user__account")


class AdminRiderListView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminListRiders",
        parameters=[
            OpenApiParameter(name, str, required=False)
            for name in ("status", "q", "area", "province", "city", "barangay")
        ],
        responses={200: AdminRiderRowSerializer(many=True)},
    )
    def get(self, request):
        riders = with_work(
            admin_riders().select_related("place__city__province", "user__account")
        )
        params = request.query_params
        wanted = params.get("status")
        if wanted:
            riders = riders.filter(status=wanted)
        # UI15-7: search, area and PSGC place.
        if params.get("q"):
            riders = riders.filter(name__icontains=params["q"].strip()[:80])
        if (params.get("area") or "").isdigit():
            riders = riders.filter(area_id=int(params["area"]))
        for key, field in (
            ("province", "place__city__province_id"),
            ("city", "place__city_id"),
            ("barangay", "place_id"),
        ):
            if params.get(key):
                riders = riders.filter(**{field: params[key]})
        riders = sorted(
            riders[:500], key=lambda r: (r.status != Rider.Status.PENDING, r.created_at)
        )
        return Response(AdminRiderRowSerializer(flag_rows(riders), many=True).data)


class AdminRiderPhotoView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRiderPhoto",
        responses={(200, "image/*"): OpenApiResponse(description="The photo")},
    )
    def get(self, request, id: int, kind: str):
        if kind not in PHOTO_FIELDS:
            raise Http404("Unknown photo.")
        rider = get_object_or_404(Rider, pk=id)
        photo = getattr(rider, PHOTO_FIELDS[kind])
        if not photo:
            raise Http404("No photo yet.")
        record_photo_view(rider, kind, by=request.user)
        return private_file(photo)


class AdminApproveRiderView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminApproveRider",
        request=None,
        responses={
            200: AdminRiderSerializer,
            409: OpenApiResponse(description="Not ready"),
        },
    )
    def post(self, request, id: int):
        rider = get_object_or_404(admin_riders(), pk=id)
        try:
            approve_rider(rider, by=request.user)
        except RiderError as error:
            return refused(error)
        return Response(AdminRiderSerializer(rider).data)


def status_refused(rider, to: str) -> tuple[str, str] | None:
    """UI37-4: changes that make no sense for this rider (a bulk action can
    pick any rider, so the server says no rather than trusting the page)."""
    if rider.status == Rider.Status.PENDING:
        return (
            "waiting_approval",
            "This rider is still waiting approval. Approve them in Approvals.",
        )
    # Pausing a paused rider changes the hold; a disabled one stays disabled.
    if to == Rider.Status.PAUSED and rider.status == Rider.Status.DISABLED:
        return ("not_approved", "A disabled rider can't be paused. Restore them first.")
    if to == Rider.Status.APPROVED and rider.status == Rider.Status.APPROVED:
        return ("already_approved", "This rider is already working.")
    return None


class AdminRiderStatusView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSetRiderStatus",
        parameters=[IDEMPOTENCY_PARAMETER],
        request=RiderStatusSerializer,
        responses={200: AdminRiderSerializer, 409: OpenApiResponse()},
    )
    @idempotent
    def post(self, request, id: int):
        rider = get_object_or_404(admin_riders(), pk=id)
        body = RiderStatusSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        refused = status_refused(rider, body.validated_data["status"])
        if refused:
            code, detail = refused
            return Response(
                {"code": code, "detail": detail}, status=status.HTTP_409_CONFLICT
            )
        set_rider_status(
            rider,
            body.validated_data["status"],
            body.validated_data["reason"],
            by=request.user,
            hold=body.validated_data.get("hold"),
        )
        return Response(AdminRiderSerializer(rider).data)


MONEY = {"max_digits": 10, "decimal_places": 2}


class EarningsQuerySerializer(serializers.Serializer):
    start = serializers.DateField(required=False)
    to = serializers.DateField(required=False)

    def get_fields(self):
        fields = super().get_fields()
        fields["from"] = fields.pop("start")
        return fields


class EarningsPeriodSerializer(serializers.Serializer):
    deliveries = serializers.IntegerField()
    fees = serializers.DecimalField(**MONEY)
    return_fees = serializers.DecimalField(**MONEY)


class EarnedOrderSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    delivered_at = serializers.DateTimeField()
    shop_name = serializers.CharField()
    fee = serializers.DecimalField(**MONEY)


class EarningsDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    deliveries = serializers.IntegerField()
    fees = serializers.DecimalField(**MONEY)


class EarningsSerializer(serializers.Serializer):
    today = EarningsPeriodSerializer()
    week = EarningsPeriodSerializer()
    month = EarningsPeriodSerializer()
    cash_on_hand = serializers.DecimalField(**MONEY)
    # UI84-5: this week, Monday to Sunday, for the Wallet chart.
    days = EarningsDaySerializer(many=True)
    orders = EarnedOrderSerializer(many=True)


class EarningsView(APIView):
    """R3: the rider's own earnings."""

    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderEarnings",
        parameters=[EarningsQuerySerializer],
        responses={200: EarningsSerializer, 400: OpenApiResponse()},
    )
    def get(self, request):
        from .earnings import EarningsError, earnings

        query = EarningsQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        try:
            body = earnings(
                own_rider(request.user),
                query.validated_data.get("from"),
                query.validated_data.get("to"),
            )
        except EarningsError as error:
            return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(EarningsSerializer(body).data)


class LocationSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)
    accuracy = serializers.FloatField(min_value=0, max_value=200)


class LocationView(APIView):
    """UI10-8: an online rider's phone shares where it is (at most every 20 s)."""

    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderShareLocation",
        request=LocationSerializer,
        responses={204: None, 409: OpenApiResponse(description="Offline")},
    )
    def post(self, request):
        from .services import share_location

        body = LocationSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            share_location(
                own_rider(request.user),
                body.validated_data["lat"],
                body.validated_data["lng"],
            )
        except RiderError as error:
            return Response({"code": error.code, "detail": str(error)}, status=409)
        return Response(status=204)


class SettleSentSerializer(serializers.Serializer):
    sent_to = serializers.CharField()


class AdminRiderSettleView(APIView):
    """UI37-3: text a rider to settle the cash they carry (every 4 hours)."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRiderSettle",
        parameters=[IDEMPOTENCY_PARAMETER],
        request=None,
        responses={200: SettleSentSerializer},
    )
    @idempotent
    def post(self, request, id: int):
        from .settle import SettleError, ask_to_settle

        rider = get_object_or_404(admin_riders(), pk=id)
        try:
            sent_to = ask_to_settle(rider, request.user)
        except SettleError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=(
                    status.HTTP_429_TOO_MANY_REQUESTS
                    if error.code == "too_soon"
                    else status.HTTP_400_BAD_REQUEST
                ),
            )
        return Response({"sent_to": sent_to})
