"""Admin operations endpoints (S3-18.1, S3-20.1, S4-07.1). Admins only."""

from datetime import datetime
from decimal import Decimal

from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from audit.models import AuditLog
from cash.models import CashRecord
from catalog.models import Area
from catalog.serializers import AreaSerializer
from orders.customer_serializers import OrderItemSerializer
from orders.models import Order

from .reports import pilot_report
from .services import (
    cash_cases,
    dashboard_items,
    decide_cash_case,
    find_orders,
    pause_area,
    shops_today,
    tiles,
)

MONEY = {"max_digits": 10, "decimal_places": 2}


class TilesSerializer(serializers.Serializer):
    orders_today = serializers.IntegerField()
    delivered_today = serializers.IntegerField()
    open_orders = serializers.IntegerField()
    riders_online = serializers.IntegerField()
    paused_areas = serializers.IntegerField()


class InboxItemSerializer(serializers.Serializer):
    kind = serializers.CharField()
    id = serializers.IntegerField()
    title = serializers.CharField()
    detail = serializers.CharField()
    since = serializers.DateTimeField()


class DashboardSerializer(serializers.Serializer):
    tiles = TilesSerializer()
    inbox = InboxItemSerializer(many=True)


class OrderRowSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name")

    class Meta:
        model = Order
        fields = ["id", "status", "shop_name", "total", "customer_mobile", "created_at"]


class CashLineSerializer(serializers.Serializer):
    type = serializers.CharField()
    amount = serializers.DecimalField(**MONEY)
    from_party = serializers.CharField()
    to_party = serializers.CharField()
    reason = serializers.CharField()
    created_at = serializers.DateTimeField()


class OfferLineSerializer(serializers.Serializer):
    rider = serializers.IntegerField(source="rider_id")
    result = serializers.CharField()
    sent_at = serializers.DateTimeField()
    answered_at = serializers.DateTimeField(allow_null=True)


class AuditLineSerializer(serializers.Serializer):
    what = serializers.CharField()
    who = serializers.IntegerField(source="who_id", allow_null=True)
    # AuditLog keeps the time in `when` (the timeline crashed on any audit row).
    when = serializers.DateTimeField()
    after = serializers.JSONField(allow_null=True)


ROLE_WORDS = {
    "merchant": "shop",
    "customer": "customer",
    "rider": "rider",
    "admin": "admin",
}


class AdminHistorySerializer(serializers.Serializer):
    """UI9-3: one step, with who did it (shop, customer, rider, admin, system)."""

    status = serializers.CharField()
    changed_at = serializers.DateTimeField()
    reason = serializers.CharField()
    undo = serializers.BooleanField()
    by_role = serializers.SerializerMethodField()
    by_name = serializers.SerializerMethodField()

    def _account(self, row):
        user = row.changed_by
        return getattr(user, "account", None) if user else None

    def get_by_role(self, row) -> str:
        account = self._account(row)
        return ROLE_WORDS.get(account.role, "admin") if account else "system"

    def get_by_name(self, row) -> str:
        account = self._account(row)
        return (account.name or account.mobile) if account else ""


class OrderTimelineSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name")
    shop_barangay = serializers.CharField(source="shop.barangay")
    area_name = serializers.CharField(source="shop.area.name")
    rider_name = serializers.SerializerMethodField()
    items = OrderItemSerializer(many=True)
    history = AdminHistorySerializer(source="status_history", many=True)
    cash = CashLineSerializer(source="cash_records", many=True)
    offers = OfferLineSerializer(many=True)
    audit = serializers.SerializerMethodField()
    # R2: the rider's proof-of-pickup photo (opened at its own private URL).
    has_pickup_photo = serializers.SerializerMethodField()
    pickup_photo_at = serializers.SerializerMethodField()
    has_delivery_photo = serializers.SerializerMethodField()
    delivery_photo_at = serializers.SerializerMethodField()
    discount_card = serializers.SerializerMethodField()
    # UI56: the customer's account, so the drawer can disable it.
    customer_id = serializers.SerializerMethodField()
    customer_disabled = serializers.SerializerMethodField()
    # UI58: active, paused or disabled.
    customer_status = serializers.SerializerMethodField()

    def _customer_account(self, order):
        return getattr(order.customer, "account", None)

    def get_customer_status(self, order) -> str:
        account = self._customer_account(order)
        return account.status if account else "active"

    def get_customer_id(self, order) -> int | None:
        account = self._customer_account(order)
        return account.pk if account and account.role == "customer" else None

    def get_customer_disabled(self, order) -> bool:
        account = self._customer_account(order)
        return bool(account and account.status == "disabled")

    class Meta:
        model = Order
        fields = [
            "id",
            "status",
            "shop",
            "shop_name",
            "rider",
            "items",
            "items_total",
            "delivery_fee",
            "service_fee",
            "discount",
            "total",
            "bill",
            "change",
            "customer_name",
            "customer_mobile",
            "customer_id",
            "customer_disabled",
            "customer_status",
            "barangay",
            "street",
            "landmark",
            "delivery_note",
            "shop_barangay",
            "area_name",
            "rider_name",
            "payment_method",
            "payment_status",
            "payment_reference",
            "needs_dispatch",
            "cash_issue",
            "has_pickup_photo",
            "pickup_photo_at",
            "has_delivery_photo",
            "delivery_photo_at",
            "senior_pwd",
            "discount_card",
            "created_at",
            "history",
            "cash",
            "offers",
            "audit",
        ]

    def get_rider_name(self, order) -> str:
        rider = order.rider
        return (rider.name or f"Rider {rider.pk}") if rider else ""

    def get_audit(self, order) -> list[dict]:
        entries = AuditLog.objects.filter(
            target_type="orders.order", target_id=str(order.pk)
        ).order_by("pk")
        return AuditLineSerializer(entries, many=True).data

    def get_has_pickup_photo(self, order) -> bool:
        from riders.models import PickupPhoto

        return PickupPhoto.objects.filter(order=order).exists()

    # UI11-4: proof photos and the Senior/PWD card, shown under their steps.
    def _photo_at(self, order, model):
        photo = model.objects.filter(order=order).exclude(image="").first()
        return photo.taken_at if photo else None

    def get_pickup_photo_at(self, order) -> datetime | None:
        from riders.models import PickupPhoto

        return self._photo_at(order, PickupPhoto)

    def get_has_delivery_photo(self, order) -> bool:
        from riders.models import DeliveryPhoto

        return self._photo_at(order, DeliveryPhoto) is not None

    def get_delivery_photo_at(self, order) -> datetime | None:
        from riders.models import DeliveryPhoto

        return self._photo_at(order, DeliveryPhoto)

    def get_discount_card(self, order) -> dict | None:
        card = order.discount_id_used
        if card is None:
            return None
        return {"id": card.pk, "kind": card.kind, "name_on_id": card.name_on_id}


class DayAnswerSerializer(serializers.Serializer):
    date = serializers.DateField()
    answer = serializers.CharField(allow_null=True)


class ShopTodaySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    status = serializers.CharField()
    answer = serializers.CharField(allow_null=True)
    reason = serializers.CharField(allow_blank=True)
    message = serializers.CharField(allow_blank=True)
    is_open = serializers.BooleanField()
    lat = serializers.FloatField()
    lng = serializers.FloatField()
    phone = serializers.CharField(allow_blank=True)
    # UI15-4
    hours_today = serializers.CharField()
    checked_in_at = serializers.DateTimeField(allow_null=True)
    area_id = serializers.IntegerField()
    area_name = serializers.CharField()
    category = serializers.CharField()
    barangay = serializers.CharField(allow_blank=True)
    barangay_code = serializers.CharField(allow_blank=True)
    city = serializers.CharField(allow_blank=True)
    city_code = serializers.CharField(allow_blank=True)
    province = serializers.CharField(allow_blank=True)
    province_code = serializers.CharField(allow_blank=True)
    last_7 = DayAnswerSerializer(many=True)
    # UI48-2
    last_28 = DayAnswerSerializer(many=True)
    joined_on = serializers.DateField()
    # UI15-5
    last_poke_at = serializers.DateTimeField(allow_null=True)
    pokes_today = serializers.IntegerField()


class PauseSerializer(serializers.Serializer):
    paused = serializers.BooleanField()
    reason = serializers.CharField(max_length=300, allow_blank=True)

    def validate(self, data):
        if data["paused"] and not data["reason"].strip():
            raise serializers.ValidationError({"reason": "Say why, for customers."})
        return data


class DashboardView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminDashboard", responses={200: DashboardSerializer})
    def get(self, request):
        return Response(
            DashboardSerializer({"tiles": tiles(), "inbox": dashboard_items()}).data
        )


class OrderSearchView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminFindOrders",
        parameters=[OpenApiParameter("q", str, required=False)],
        responses={200: OrderRowSerializer(many=True)},
    )
    def get(self, request):
        orders = find_orders(request.query_params.get("q", ""))
        return Response(OrderRowSerializer(orders, many=True).data)


class OrderTimelineView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminOrderTimeline", responses={200: OrderTimelineSerializer}
    )
    def get(self, request, id: int):
        order = get_object_or_404(
            Order.objects.select_related(
                "shop", "shop__area", "rider"
            ).prefetch_related(
                "items", "status_history__changed_by__account", "cash_records", "offers"
            ),
            pk=id,
        )
        return Response(OrderTimelineSerializer(order).data)


class ShopsTodayView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopsToday",
        parameters=[
            OpenApiParameter("area", int, required=False),
            OpenApiParameter("province", str, required=False),
            OpenApiParameter("city", str, required=False),
            OpenApiParameter("barangay", str, required=False),
        ],
        responses={200: ShopTodaySerializer(many=True)},
    )
    def get(self, request):
        area_id = request.query_params.get("area")
        areas = (
            Area.objects.filter(pk=area_id)
            if area_id
            else Area.objects.filter(active=True)
        )
        rows = [row for area in areas for row in shops_today(area)]
        # UI15-4: narrow to a PSGC place (province, city or barangay code).
        for key in ("province", "city", "barangay"):
            code = request.query_params.get(key)
            if code is None:
                continue
            if not (code.isdigit() and len(code) == 9):
                raise ValidationError({key: "A 9-digit PSGC code."})
            rows = [r for r in rows if r[f"{key}_code"] == code]
        return Response(ShopTodaySerializer(rows, many=True).data)


class AreaPauseView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminPauseArea",
        request=PauseSerializer,
        responses={200: AreaSerializer},
    )
    def post(self, request, id: int):
        area = get_object_or_404(Area, pk=id)
        body = PauseSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        area = pause_area(
            area,
            body.validated_data["paused"],
            body.validated_data["reason"].strip(),
            by=request.user,
        )
        return Response(AreaSerializer(area).data)


class CashCaseSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name")
    cash = CashLineSerializer(source="cash_records", many=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "status",
            "shop_name",
            "total",
            "cash_issue",
            "created_at",
            "cash",
        ]


class CorrectionSerializer(serializers.Serializer):
    amount = serializers.DecimalField(**MONEY, min_value=Decimal("0.01"))
    from_party = serializers.ChoiceField(choices=CashRecord.Party.choices)
    to_party = serializers.ChoiceField(choices=CashRecord.Party.choices)


class DecisionSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=500)
    correction = CorrectionSerializer(required=False)


class CashCasesView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminCashCases", responses={200: CashCaseSerializer(many=True)}
    )
    def get(self, request):
        return Response(CashCaseSerializer(cash_cases()[:200], many=True).data)


class CashCaseDecisionView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminDecideCashCase",
        request=DecisionSerializer,
        responses={200: CashCaseSerializer},
    )
    def post(self, request, id: int):
        order = get_object_or_404(Order, pk=id)
        body = DecisionSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        decide_cash_case(
            order,
            body.validated_data["note"],
            body.validated_data.get("correction"),
            by=request.user,
        )
        return Response(CashCaseSerializer(Order.objects.get(pk=id)).data)


class ReportQuerySerializer(serializers.Serializer):
    start = serializers.DateField()
    end = serializers.DateField()
    area = serializers.IntegerField(required=False, min_value=1)

    def validate(self, data):
        if data["end"] < data["start"]:
            raise serializers.ValidationError("The end comes before the start.")
        return data


class AverageSerializer(serializers.Serializer):
    average_minutes = serializers.FloatField(allow_null=True)


class AcceptanceSerializer(AverageSerializer):
    share_in_time = serializers.FloatField(allow_null=True)


class DeliverySerializer(AverageSerializer):
    failed = serializers.IntegerField()


class CashReportSerializer(serializers.Serializer):
    delivered_with_matching_cash = serializers.IntegerField()
    open_cash_problems = serializers.IntegerField()


class UndoCountSerializer(serializers.Serializer):
    shop_id = serializers.IntegerField()
    shop = serializers.CharField()
    count = serializers.IntegerField()


class ReportSerializer(serializers.Serializer):
    start = serializers.DateField()
    end = serializers.DateField()
    orders = serializers.IntegerField()
    by_status = serializers.DictField(child=serializers.IntegerField())
    acceptance = AcceptanceSerializer()
    preparation = AverageSerializer()
    delivery = DeliverySerializer()
    cash = CashReportSerializer()
    # M9: undone order steps per shop (spots shops gaming the timers).
    undos = UndoCountSerializer(many=True)


class ReportView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReport",
        parameters=[ReportQuerySerializer],
        responses={200: ReportSerializer},
    )
    def get(self, request):
        query = ReportQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        data = query.validated_data
        report = pilot_report(data["start"], data["end"], data.get("area"))
        return Response(ReportSerializer(report).data)


class ChartQuerySerializer(ReportQuerySerializer):
    """UI23-4: same dates and area as the report; at most 366 days, never
    ending in the future; compare=1 adds the previous period (overview)."""

    compare = serializers.BooleanField(required=False, default=False)

    def validate(self, data):
        from django.utils import timezone

        data = super().validate(data)
        if (data["end"] - data["start"]).days + 1 > 366:
            raise serializers.ValidationError("Pick at most 366 days.")
        if data["end"] > timezone.localdate():
            raise serializers.ValidationError("The end is in the future.")
        return data


class ReportChartsView(APIView):
    """UI23-4: one Reports section's chart data (see ops/report_charts.py)."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReportCharts",
        parameters=[ChartQuerySerializer],
        responses={200: OpenApiTypes.OBJECT},
    )
    def get(self, request, section: str):
        from django.http import Http404

        from .report_charts import SECTIONS, build

        if section not in SECTIONS:
            raise Http404
        query = ChartQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        data = query.validated_data
        return Response(
            build(
                section, data["start"], data["end"], data.get("area"), data["compare"]
            )
        )


# UI15-5: poke shops that haven't checked in.
class PokeResultSerializer(serializers.Serializer):
    poked_at = serializers.DateTimeField()
    next_at = serializers.DateTimeField()


class PokeManyRequestSerializer(serializers.Serializer):
    ids = serializers.ListField(
        child=serializers.IntegerField(), min_length=1, max_length=500
    )


class PokeManyResultSerializer(serializers.Serializer):
    poked = serializers.ListField(child=serializers.IntegerField())
    skipped = serializers.IntegerField()


class ShopPokeView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminPokeShop",
        request=None,
        responses={201: PokeResultSerializer},
    )
    def post(self, request, id: int):
        from catalog.models import Shop

        from .pokes import PokeError, next_poke_at, poke

        shop = get_object_or_404(Shop.objects.select_related("owner__account"), pk=id)
        try:
            item = poke(shop, by=request.user)
        except PokeError as error:
            return Response(
                {"code": error.code, "detail": str(error)}, status=error.status
            )
        return Response(
            PokeResultSerializer(
                {"poked_at": item.created_at, "next_at": next_poke_at(shop)}
            ).data,
            status=201,
        )


class ShopPokeManyView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminPokeShops",
        request=PokeManyRequestSerializer,
        responses={200: PokeManyResultSerializer},
    )
    def post(self, request):
        from catalog.models import Shop

        from .pokes import poke_many

        body = PokeManyRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        shops = (
            Shop.objects.filter(pk__in=body.validated_data["ids"])
            .select_related("owner__account")
            .order_by("pk")
        )
        poked, skipped = poke_many(shops, by=request.user)
        skipped += len(set(body.validated_data["ids"])) - len(poked) - skipped
        return Response({"poked": poked, "skipped": skipped})
