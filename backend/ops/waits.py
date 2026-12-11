"""UI10-6: how long orders wait, per area, from the status history.

- Wait for a rider: from "ready" to "with_rider".
- Order to door: from "new" to "delivered".
Median and 90th percentile in whole minutes, slowest area first. Orders
placed today (Manila) or in the last 7 days; at most 2000; cached 60 s.
"""

from __future__ import annotations

from collections import defaultdict
from datetime import timedelta
from statistics import median, quantiles

from django.core.cache import cache
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.hours import local_now
from orders.models import Order, OrderStatusHistory

PERIODS = ("today", "7d")
CAP = 2000


def _p90(values: list[float]) -> float:
    if len(values) < 2:
        return values[0]
    return quantiles(values, n=10, method="inclusive")[-1]


def area_waits(period: str = "today") -> list[dict]:
    now = local_now()
    start = (
        now.replace(hour=0, minute=0, second=0, microsecond=0)
        if period == "today"
        else now - timedelta(days=7)
    )
    orders = dict(
        Order.objects.filter(created_at__gte=start)
        .order_by("-created_at")
        .values_list("pk", "shop__area__name")[:CAP]
    )
    times: dict[int, dict[str, object]] = defaultdict(dict)
    for order_id, status, at in OrderStatusHistory.objects.filter(
        order_id__in=list(orders),
        status__in=["new", "ready", "with_rider", "delivered"],
    ).values_list("order_id", "status", "changed_at"):
        times[order_id].setdefault(status, at)  # the first time it entered each step
    rider: dict[str, list[float]] = defaultdict(list)
    door: dict[str, list[float]] = defaultdict(list)
    for order_id, steps in times.items():
        area = orders[order_id]
        if "ready" in steps and "with_rider" in steps:
            rider[area].append(
                (steps["with_rider"] - steps["ready"]).total_seconds() / 60
            )
        if "new" in steps and "delivered" in steps:
            door[area].append((steps["delivered"] - steps["new"]).total_seconds() / 60)
    rows = [
        {
            "area": area,
            "orders": len(rider[area]),
            "rider_wait_median": round(median(rider[area])),
            "rider_wait_p90": round(_p90(rider[area])),
            "door_median": round(median(door[area])) if door.get(area) else None,
        }
        for area in rider
    ]
    return sorted(rows, key=lambda r: (-r["rider_wait_median"], r["area"]))


def cached_waits(period: str) -> list[dict]:
    key = f"admin-area-waits:{period}"
    rows = cache.get(key)
    if rows is None:
        rows = area_waits(period)
        cache.set(key, rows, 60)
    return rows


class AreaWaitSerializer(serializers.Serializer):
    area = serializers.CharField()
    orders = serializers.IntegerField()
    rider_wait_median = serializers.IntegerField()
    rider_wait_p90 = serializers.IntegerField()
    door_median = serializers.IntegerField(allow_null=True)


class AreaWaitsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminAreaWaits",
        parameters=[
            OpenApiParameter(
                "period",
                str,
                OpenApiParameter.QUERY,
                required=False,
                enum=list(PERIODS),
            )
        ],
        responses=AreaWaitSerializer(many=True),
    )
    def get(self, request):
        period = request.query_params.get("period", "today")
        if period not in PERIODS:
            raise ValidationError({"period": "today or 7d."})
        return Response(AreaWaitSerializer(cached_waits(period), many=True).data)
