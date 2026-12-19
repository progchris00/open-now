"""UI15-6: one shop's page for admins: sales by period against the period
before, acceptance, a 30-day trend, the menu and 30 days of check-ins."""

from __future__ import annotations

from datetime import datetime, timedelta
from decimal import Decimal

from django.db.models import Count, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.hours import local_now
from catalog.models import DailyCheckIn, Product, Shop
from orders.models import Order

PERIODS = {
    "today": "Today",
    "yesterday": "Yesterday",
    "week": "This week",
    "month": "This month",
    "last_30": "Last 30 days",
}


def windows(
    key: str, now: datetime
) -> tuple[tuple[datetime, datetime], tuple[datetime, datetime]]:
    """(this period, the period before): same length, just before."""
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if key == "today":
        span = (midnight, now)
        return span, (midnight - timedelta(days=1), now - timedelta(days=1))
    if key == "yesterday":
        start = midnight - timedelta(days=1)
        return (start, midnight), (start - timedelta(days=1), start)
    if key == "week":
        start = midnight - timedelta(days=midnight.weekday())
        return (start, now), (start - timedelta(days=7), now - timedelta(days=7))
    if key == "month":
        start = midnight.replace(day=1)
        before = (start - timedelta(days=1)).replace(day=1)
        return (start, now), (before, before + (now - start))
    return (now - timedelta(days=30), now), (
        now - timedelta(days=60),
        now - timedelta(days=30),
    )


def _sum(orders, start, end) -> tuple[Decimal, int]:
    row = orders.filter(created_at__gte=start, created_at__lt=end).aggregate(
        sales=Sum("items_total"), n=Count("id")
    )
    return row["sales"] or Decimal("0"), row["n"]


def overview(shop: Shop, keys: list[str], now: datetime | None = None) -> dict:
    now = local_now(now)
    delivered = Order.objects.filter(shop=shop, status=Order.Status.DELIVERED)
    periods = []
    for key in keys:
        (start, end), (p_start, p_end) = windows(key, now)
        sales, n = _sum(delivered, start, end)
        prev, prev_n = _sum(delivered, p_start, p_end)
        change = (
            None
            if prev == 0
            else ((sales - prev) / prev * 100).quantize(Decimal("0.1"))
        )
        periods.append(
            {
                "key": key,
                "label": PERIODS[key],
                "sales": sales,
                "orders": n,
                "avg_order_value": (sales / n).quantize(Decimal("0.01"))
                if n
                else Decimal("0"),
                "previous_sales": prev,
                "previous_orders": prev_n,
                "change": change,
            }
        )
    month = Order.objects.filter(shop=shop, created_at__gte=now - timedelta(days=30))
    answered = month.exclude(status=Order.Status.NEW)
    total = answered.count()
    accepted = answered.exclude(status=Order.Status.REJECTED).count()
    first = (now - timedelta(days=29)).date()
    by_day: dict = {}
    for created, value in delivered.filter(created_at__date__gte=first).values_list(
        "created_at", "items_total"
    ):
        day = timezone.localtime(created).date()
        sales, n = by_day.get(day, (Decimal("0"), 0))
        by_day[day] = (sales + value, n + 1)
    daily = []
    for i in range(30):
        day = first + timedelta(days=i)
        sales, n = by_day.get(day, (Decimal("0"), 0))
        daily.append({"date": day, "sales": sales, "orders": n})
    return {
        "periods": periods,
        "acceptance_rate": round(accepted * 100 / total) if total else None,
        "daily": daily,
    }


class PeriodSerializer(serializers.Serializer):
    key = serializers.CharField()
    label = serializers.CharField()
    sales = serializers.DecimalField(max_digits=12, decimal_places=2)
    orders = serializers.IntegerField()
    avg_order_value = serializers.DecimalField(max_digits=12, decimal_places=2)
    previous_sales = serializers.DecimalField(max_digits=12, decimal_places=2)
    previous_orders = serializers.IntegerField()
    change = serializers.DecimalField(max_digits=8, decimal_places=1, allow_null=True)


class DaySalesSerializer(serializers.Serializer):
    date = serializers.DateField()
    sales = serializers.DecimalField(max_digits=12, decimal_places=2)
    orders = serializers.IntegerField()


class OverviewSerializer(serializers.Serializer):
    periods = PeriodSerializer(many=True)
    acceptance_rate = serializers.IntegerField(allow_null=True)
    daily = DaySalesSerializer(many=True)


class ShopOverviewView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopOverview",
        parameters=[
            OpenApiParameter(
                "periods",
                str,
                required=False,
                description="Comma-separated: today,yesterday,week,month,last_30",
            )
        ],
        responses={200: OverviewSerializer},
    )
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        raw = request.query_params.get("periods") or "yesterday,week,month"
        keys = [k for k in raw.split(",") if k]
        if not keys or any(k not in PERIODS for k in keys):
            raise ValidationError({"periods": "Choose from " + ", ".join(PERIODS)})
        return Response(OverviewSerializer(overview(shop, keys)).data)


class AdminProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["id", "name", "price", "available", "section", "photo_url"]


class ShopProductsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopProducts",
        responses={200: AdminProductSerializer(many=True)},
    )
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        products = shop.products.filter(archived=False).order_by(
            "section", "position", "name"
        )
        return Response(AdminProductSerializer(products, many=True).data)


class CheckInDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    answer = serializers.CharField(allow_null=True)
    answered_at = serializers.DateTimeField(allow_null=True)


class ShopCheckInsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopCheckIns",
        responses={200: CheckInDaySerializer(many=True)},
    )
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        today = local_now().date()
        first = today - timedelta(days=29)
        found = {
            c.date: c for c in DailyCheckIn.objects.filter(shop=shop, date__gte=first)
        }
        rows = []
        for i in range(30):
            day = first + timedelta(days=i)
            c = found.get(day)
            rows.append(
                {
                    "date": day,
                    "answer": c.answer if c else None,
                    "answered_at": c.answered_at if c else None,
                }
            )
        return Response(CheckInDaySerializer(rows, many=True).data)
