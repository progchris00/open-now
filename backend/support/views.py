"""Complaints, blocks and inquiries endpoints (S4-11.1, S4-12.1, S2-18.1)."""

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanOrder, IsAdmin, IsMerchant
from accounts.phone import InvalidMobile, normalize_mobile
from catalog.models import Shop
from core.turnstile import TURNSTILE_PARAMETER, requires_turnstile
from orders.models import Order
from shops.views import own_shop_or_404

from .models import BlockedNumber, Complaint, Inquiry
from .services import (
    SupportError,
    block,
    report_not_mine,
    report_problem,
    resolve,
    send_inquiry,
    unblock,
)


class ComplaintSerializer(serializers.ModelSerializer):
    class Meta:
        model = Complaint
        fields = [
            "id",
            "order",
            "type",
            "details",
            "status",
            "resolution",
            "created_at",
        ]
        read_only_fields = ["status", "resolution", "created_at"]


class NotMineSerializer(serializers.Serializer):
    order = serializers.IntegerField()
    mobile = serializers.CharField(max_length=32)
    details = serializers.CharField(max_length=1000, allow_blank=True)


class ResolveSerializer(serializers.Serializer):
    resolution = serializers.CharField(max_length=1000)
    # T3: a refund reverses the order's Balik Suki points.
    refund = serializers.BooleanField(required=False, default=False)


class BlockSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlockedNumber
        fields = ["id", "mobile", "reason", "active", "created_at"]
        read_only_fields = ["active", "created_at"]


class InquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = Inquiry
        fields = ["id", "shop", "name", "mobile", "message", "created_at"]
        read_only_fields = ["created_at"]


def mobile_or_400(raw: str) -> str:
    try:
        return normalize_mobile(raw)
    except InvalidMobile as error:
        raise serializers.ValidationError({"mobile": str(error)}) from error


def refused(error: Exception) -> Response:
    return Response({"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST)


class ComplaintView(APIView):
    permission_classes = [CanOrder]

    @extend_schema(
        operation_id="reportProblem",
        request=ComplaintSerializer,
        responses={201: ComplaintSerializer},
    )
    def post(self, request):
        body = ComplaintSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            complaint = report_problem(
                body.validated_data["order"],
                by=request.user,
                type=body.validated_data["type"],
                details=body.validated_data["details"],
            )
        except SupportError as error:
            return refused(error)
        return Response(
            ComplaintSerializer(complaint).data, status=status.HTTP_201_CREATED
        )


class NotMineView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="reportNotMyOrder",
        request=NotMineSerializer,
        responses={201: ComplaintSerializer},
    )
    def post(self, request):
        body = NotMineSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        order = Order.objects.filter(pk=body.validated_data["order"]).first()
        try:
            if order is None:
                raise SupportError("Use the number that got the text about this order.")
            complaint = report_not_mine(
                order,
                mobile=mobile_or_400(body.validated_data["mobile"]),
                details=body.validated_data["details"],
            )
        except SupportError as error:
            return refused(error)
        return Response(
            ComplaintSerializer(complaint).data, status=status.HTTP_201_CREATED
        )


class AdminComplaintSerializer(ComplaintSerializer):
    """UI23-1: the admin list also names the shop and the reporter."""

    shop_id = serializers.IntegerField(source="order.shop_id", read_only=True)
    shop_name = serializers.CharField(source="order.shop.name", read_only=True)

    class Meta(ComplaintSerializer.Meta):
        fields = ComplaintSerializer.Meta.fields + [
            "shop_id",
            "shop_name",
            "reporter_mobile",
            "resolved_at",
        ]


class AdminComplaintsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminComplaints",
        responses={200: AdminComplaintSerializer(many=True)},
    )
    def get(self, request):
        complaints = Complaint.objects.select_related("order__shop").order_by(
            "status", "created_at"
        )[:500]
        return Response(AdminComplaintSerializer(complaints, many=True).data)


class ComplaintSummarySerializer(serializers.Serializer):
    open = serializers.IntegerField()
    older_than_day = serializers.IntegerField()
    resolved_week = serializers.IntegerField()
    resolved = serializers.IntegerField()
    all = serializers.IntegerField()
    blocked = serializers.IntegerField()
    avg_resolve_hours = serializers.FloatField(allow_null=True)
    by_type = serializers.DictField(child=serializers.IntegerField())


class AdminComplaintSummaryView(APIView):
    """UI23-1: the Complaints tiles and Show counts."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminComplaintSummary",
        responses={200: ComplaintSummarySerializer},
    )
    def get(self, request):
        from datetime import timedelta

        from django.db.models import Avg, Count, F
        from django.utils import timezone

        now = timezone.now()
        open_ = Complaint.objects.filter(status=Complaint.Status.OPEN)
        resolved = Complaint.objects.filter(status=Complaint.Status.RESOLVED)
        month = timezone.localtime(now).replace(
            day=1, hour=0, minute=0, second=0, microsecond=0
        )
        took = resolved.filter(
            resolved_at__isnull=False, resolved_at__gte=month
        ).aggregate(t=Avg(F("resolved_at") - F("created_at")))["t"]
        by_type = dict(
            open_.values_list("type").annotate(n=Count("pk")).values_list("type", "n")
        )
        return Response(
            ComplaintSummarySerializer(
                {
                    "open": open_.count(),
                    "older_than_day": open_.filter(
                        created_at__lt=now - timedelta(hours=24)
                    ).count(),
                    "resolved_week": resolved.filter(
                        resolved_at__gte=now - timedelta(days=7)
                    ).count(),
                    "resolved": resolved.count(),
                    "all": Complaint.objects.count(),
                    "blocked": BlockedNumber.objects.filter(active=True).count(),
                    "avg_resolve_hours": round(took.total_seconds() / 3600, 1)
                    if took
                    else None,
                    "by_type": by_type,
                }
            ).data
        )


class AdminResolveView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminResolveComplaint",
        request=ResolveSerializer,
        responses={200: ComplaintSerializer},
    )
    def post(self, request, id: int):
        complaint = get_object_or_404(Complaint, pk=id)
        body = ResolveSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        resolve(
            complaint,
            body.validated_data["resolution"],
            by=request.user,
            refund=body.validated_data["refund"],
        )
        return Response(ComplaintSerializer(complaint).data)


class AdminBlocksView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminBlocks", responses={200: BlockSerializer(many=True)}
    )
    def get(self, request):
        return Response(
            BlockSerializer(BlockedNumber.objects.all()[:300], many=True).data
        )

    @extend_schema(
        operation_id="adminBlockNumber",
        request=BlockSerializer,
        responses={201: BlockSerializer},
    )
    def post(self, request):
        body = BlockSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        entry = block(
            mobile_or_400(body.validated_data["mobile"]),
            body.validated_data["reason"],
            by=request.user,
        )
        return Response(BlockSerializer(entry).data, status=status.HTTP_201_CREATED)


class AdminUnblockView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminUnblockNumber",
        request=None,
        responses={200: BlockSerializer},
    )
    def post(self, request, id: int):
        entry = unblock(get_object_or_404(BlockedNumber, pk=id), by=request.user)
        return Response(BlockSerializer(entry).data)


class InquiryView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="sendInquiry",
        parameters=[TURNSTILE_PARAMETER],
        request=InquirySerializer,
        responses={201: InquirySerializer},
    )
    @requires_turnstile()
    def post(self, request):
        body = InquirySerializer(data=request.data)
        body.is_valid(raise_exception=True)
        shop = get_object_or_404(Shop, pk=body.validated_data["shop"].pk)
        try:
            inquiry = send_inquiry(
                shop,
                name=body.validated_data["name"],
                mobile=mobile_or_400(body.validated_data["mobile"]),
                message=body.validated_data["message"],
            )
        except SupportError as error:
            return refused(error)
        return Response(InquirySerializer(inquiry).data, status=status.HTTP_201_CREATED)


class MerchantInquiriesView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="merchantInquiries", responses={200: InquirySerializer(many=True)}
    )
    def get(self, request):
        shop = own_shop_or_404(request.user)
        return Response(InquirySerializer(shop.inquiries.all()[:100], many=True).data)
