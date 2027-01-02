"""UI15-7: one rider's page for admins: deliveries and earnings by period
against the period before, offers accepted, cash on hand, recent deliveries."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.hours import local_now
from ops.shop_page import PERIODS, windows
from orders.models import Order

from .models import Offer, Rider
from .views import AdminRiderDetailSerializer, admin_riders


def _sum(orders, start, end) -> tuple[int, Decimal]:
    row = orders.filter(created_at__gte=start, created_at__lt=end).aggregate(
        n=Count("id"), fees=Sum("delivery_fee")
    )
    return row["n"], row["fees"] or Decimal("0")


def overview(rider: Rider, keys: list[str]) -> dict:
    now = local_now()
    delivered = Order.objects.filter(rider=rider, status=Order.Status.DELIVERED)
    periods = []
    for key in keys:
        (start, end), (p_start, p_end) = windows(key, now)
        n, fees = _sum(delivered, start, end)
        prev_n, prev = _sum(delivered, p_start, p_end)
        periods.append(
            {
                "key": key,
                "label": PERIODS[key],
                "deliveries": n,
                "earnings": fees,
                "avg_fee": (fees / n).quantize(Decimal("0.01")) if n else Decimal("0"),
                "previous_deliveries": prev_n,
                "previous_earnings": prev,
                "change": None
                if prev == 0
                else ((fees - prev) / prev * 100).quantize(Decimal("0.1")),
            }
        )
    offers = Offer.objects.filter(
        rider=rider, sent_at__gte=now - timedelta(days=30)
    ).exclude(result=Offer.Result.PENDING)
    total = offers.count()
    accepted = offers.filter(result=Offer.Result.ACCEPTED).count()
    return {
        "periods": periods,
        "offer_acceptance": round(accepted * 100 / total) if total else None,
        "cash_on_hand": rider.cash_on_hand,
    }


class RiderPeriodSerializer(serializers.Serializer):
    key = serializers.CharField()
    label = serializers.CharField()
    deliveries = serializers.IntegerField()
    earnings = serializers.DecimalField(max_digits=12, decimal_places=2)
    avg_fee = serializers.DecimalField(max_digits=12, decimal_places=2)
    previous_deliveries = serializers.IntegerField()
    previous_earnings = serializers.DecimalField(max_digits=12, decimal_places=2)
    change = serializers.DecimalField(max_digits=8, decimal_places=1, allow_null=True)


class RiderOverviewSerializer(serializers.Serializer):
    periods = RiderPeriodSerializer(many=True)
    offer_acceptance = serializers.IntegerField(allow_null=True)
    cash_on_hand = serializers.DecimalField(max_digits=12, decimal_places=2)


class RiderDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRider", responses={200: AdminRiderDetailSerializer}
    )
    def get(self, request, id: int):
        rider = get_object_or_404(
            admin_riders().select_related("place__city__province"), pk=id
        )
        return Response(AdminRiderDetailSerializer(rider).data)


class RiderOverviewView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRiderOverview",
        parameters=[OpenApiParameter("periods", str, required=False)],
        responses={200: RiderOverviewSerializer},
    )
    def get(self, request, id: int):
        rider = get_object_or_404(Rider, pk=id)
        keys = [
            k
            for k in (
                request.query_params.get("periods") or "yesterday,week,month"
            ).split(",")
            if k
        ]
        if not keys or any(k not in PERIODS for k in keys):
            raise ValidationError({"periods": "Choose from " + ", ".join(PERIODS)})
        return Response(RiderOverviewSerializer(overview(rider, keys)).data)


class RiderDeliverySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    shop_name = serializers.CharField(source="shop.name")
    barangay = serializers.CharField()
    created_at = serializers.DateTimeField()
    delivery_fee = serializers.DecimalField(max_digits=10, decimal_places=2)


class RiderDeliveriesView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRiderDeliveries",
        responses={200: RiderDeliverySerializer(many=True)},
    )
    def get(self, request, id: int):
        rider = get_object_or_404(Rider, pk=id)
        orders = (
            Order.objects.filter(rider=rider, status=Order.Status.DELIVERED)
            .select_related("shop")
            .order_by("-created_at")[:50]
        )
        return Response(RiderDeliverySerializer(orders, many=True).data)
