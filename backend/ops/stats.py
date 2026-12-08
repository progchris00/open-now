"""UI5-3: the admin dashboard's statistics, in one call.

Today (Asia/Manila, midnight to now) beside the same stretch of the same
weekday last week, so "up 20%" compares like with like. Each number is
cheap: counts and sums, no per-order loops except the delivery times of
today's delivered orders (capped).
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import ExtractHour
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from billing.models import BillPayment, MonthlyBill
from catalog.hours import local_now
from orders.models import Order, OrderStatusHistory
from riders.models import Rider

STOPPED = [
    Order.Status.CANCELLED,
    Order.Status.REJECTED,
    Order.Status.FAILED,
    Order.Status.NOT_COLLECTED,
]


def _window(start, end) -> dict:
    orders = Order.objects.filter(created_at__gte=start, created_at__lt=end)
    totals = orders.aggregate(
        orders=Count("id"),
        stopped=Count("id", filter=Q(status__in=STOPPED)),
        sales=Sum("total", filter=Q(status=Order.Status.DELIVERED)),
    )
    hours = [0] * 24
    for row in (
        orders.annotate(hour=ExtractHour("created_at"))
        .values("hour")
        .annotate(n=Count("id"))
    ):
        hours[row["hour"]] = row["n"]
    return {
        "orders": totals["orders"],
        "stopped": totals["stopped"],
        "sales": totals["sales"] or Decimal("0.00"),
        "hours": hours,
        "query": orders,
    }


def _delivery_minutes(orders) -> float | None:
    delivered = OrderStatusHistory.objects.filter(
        order__in=orders.filter(status=Order.Status.DELIVERED), status="delivered"
    ).select_related("order")[:2000]
    minutes = [
        (row.changed_at - row.order.created_at).total_seconds() / 60
        for row in delivered
    ]
    return round(sum(minutes) / len(minutes), 1) if minutes else None


def stats() -> dict:
    now = local_now()
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week = timedelta(days=7)
    today = _window(start, now)
    before = _window(start - week, now - week)
    top = (
        today["query"]
        .values("shop_id", "shop__name")
        .annotate(orders=Count("id"))
        .order_by("-orders", "shop__name")[:5]
    )
    month = start.date().replace(day=1)
    return {
        "orders": today["orders"],
        "orders_last_week": before["orders"],
        "sales": today["sales"],
        "sales_last_week": before["sales"],
        "cancelled_share": (
            round(today["stopped"] / today["orders"], 3) if today["orders"] else None
        ),
        "delivery_minutes": _delivery_minutes(today["query"]),
        "per_hour": today["hours"],
        "per_hour_last_week": before["hours"],
        "top_shops": [
            {"id": row["shop_id"], "name": row["shop__name"], "orders": row["orders"]}
            for row in top
        ],
        "riders_online": Rider.objects.filter(online=True).count(),
        "cash_with_riders": Rider.objects.filter(online=True).aggregate(
            total=Sum("cash_on_hand")
        )["total"]
        or Decimal("0.00"),
        "bills_due": MonthlyBill.objects.filter(
            status=MonthlyBill.Status.OPEN
        ).aggregate(total=Sum("total"))["total"]
        or Decimal("0.00"),
        "bills_collected_this_month": BillPayment.objects.filter(
            paid_at__date__gte=month
        ).aggregate(total=Sum("amount"))["total"]
        or Decimal("0.00"),
    }


MONEY = {"max_digits": 12, "decimal_places": 2}


class TopShopSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    orders = serializers.IntegerField()


class AdminStatsSerializer(serializers.Serializer):
    orders = serializers.IntegerField()
    orders_last_week = serializers.IntegerField()
    sales = serializers.DecimalField(**MONEY)
    sales_last_week = serializers.DecimalField(**MONEY)
    cancelled_share = serializers.FloatField(allow_null=True)
    delivery_minutes = serializers.FloatField(allow_null=True)
    per_hour = serializers.ListField(child=serializers.IntegerField())
    per_hour_last_week = serializers.ListField(child=serializers.IntegerField())
    top_shops = TopShopSerializer(many=True)
    riders_online = serializers.IntegerField()
    cash_with_riders = serializers.DecimalField(**MONEY)
    bills_due = serializers.DecimalField(**MONEY)
    bills_collected_this_month = serializers.DecimalField(**MONEY)


class StatsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminStats", responses={200: AdminStatsSerializer})
    def get(self, request):
        return Response(AdminStatsSerializer(stats()).data)
