"""UI5-3: the admin dashboard's statistics, in one call.

Today (Asia/Manila, midnight to now) beside the same stretch of the same
weekday last week, so "up 20%" compares like with like. Each number is
cheap: counts and sums, no per-order loops except the delivery times of
today's delivered orders (capped).
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Min, Q, Sum
from django.db.models.functions import ExtractHour
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from billing.models import BillPayment, MonthlyBill
from catalog.hours import local_now
from orders.models import OPEN_STATUSES, Order, OrderStatusHistory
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


def _extras(today: dict, start, month) -> dict:
    """UI7-6: the figures an admin may add to the dashboard."""
    from .money_views import payments_needing_admin

    delivered = today["query"].filter(status=Order.Status.DELIVERED).count()
    since = start - timedelta(days=30)
    recent = Order.objects.filter(created_at__gte=since).values("customer").distinct()
    recent_count = recent.count()
    repeat = (
        Order.objects.filter(customer__in=recent)
        .values("customer")
        .annotate(n=Count("id"))
        .filter(n__gte=2)
        .count()
    )
    overdue = MonthlyBill.objects.filter(
        status=MonthlyBill.Status.OPEN, due_date__lt=start.date()
    ).aggregate(total=Sum("total"), n=Count("id"))
    return {
        "avg_order_value": (
            (today["sales"] / delivered).quantize(Decimal("0.01"))
            if delivered
            else None
        ),
        "open_orders": Order.objects.filter(status__in=OPEN_STATUSES).count(),
        "waiting_for_rider": Order.objects.filter(
            needs_dispatch=True, rider__isnull=True, status=Order.Status.READY
        ).count(),
        "new_customers": Order.objects.values("customer")
        .annotate(first=Min("created_at"))
        .filter(first__gte=start)
        .count(),
        "repeat_rate": round(repeat / recent_count, 3) if recent_count else None,
        "bills_overdue": overdue["total"] or Decimal("0.00"),
        "bills_overdue_count": overdue["n"],
        "payments_to_check": payments_needing_admin().count(),
        "refunds_this_month": Order.objects.filter(
            payment_status=Order.PaymentStatus.REFUNDED,
            refund_due_at__date__gte=month,
        ).aggregate(total=Sum("total"))["total"]
        or Decimal("0.00"),
    }


def _slowest() -> dict:
    """UI10-6: the area where orders wait longest for a rider today."""
    from .waits import cached_waits

    rows = cached_waits("today")
    top = rows[0] if rows else None
    return {
        "slowest_area": top["area"] if top else None,
        "slowest_area_minutes": top["rider_wait_median"] if top else None,
    }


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
        **_extras(today, start, month),
        **_slowest(),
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
    avg_order_value = serializers.DecimalField(**MONEY, allow_null=True)
    open_orders = serializers.IntegerField()
    waiting_for_rider = serializers.IntegerField()
    new_customers = serializers.IntegerField()
    repeat_rate = serializers.FloatField(allow_null=True)
    bills_overdue = serializers.DecimalField(**MONEY)
    bills_overdue_count = serializers.IntegerField()
    payments_to_check = serializers.IntegerField()
    refunds_this_month = serializers.DecimalField(**MONEY)
    slowest_area = serializers.CharField(allow_null=True)
    slowest_area_minutes = serializers.IntegerField(allow_null=True)


class StatsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminStats", responses={200: AdminStatsSerializer})
    def get(self, request):
        return Response(AdminStatsSerializer(stats()).data)
