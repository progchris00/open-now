"""UI7-5: "At a glance" for the admin dashboard.

Approved riders, customers who ordered and approved shops, bucketed by
hour (last 24), day (30), week (12) or month (12), in Asia/Manila. Riders
and shops are running totals at the end of each bucket (approved ones, by
when they signed up); customers are distinct customers with an order in the
bucket. Cached for 60 s.
"""

from __future__ import annotations

from bisect import bisect_right
from datetime import datetime, timedelta

from django.core.cache import cache
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.hours import local_now
from catalog.models import Shop
from orders.models import Order
from riders.models import Rider

PERIODS = {"hour": 24, "day": 30, "week": 12, "month": 12}


def _month_start(moment: datetime, back: int) -> datetime:
    month = moment.month - 1 - back
    year = moment.year + month // 12
    return moment.replace(
        year=year,
        month=month % 12 + 1,
        day=1,
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    )


def buckets(period: str, now: datetime) -> list[datetime]:
    """Bucket edges, oldest first; the last bucket runs from its start to now."""
    count = PERIODS[period]
    if period == "hour":
        top = now.replace(minute=0, second=0, microsecond=0)
        starts = [top - timedelta(hours=i) for i in range(count - 1, -1, -1)]
    elif period == "day":
        top = now.replace(hour=0, minute=0, second=0, microsecond=0)
        starts = [top - timedelta(days=i) for i in range(count - 1, -1, -1)]
    elif period == "week":
        top = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(
            days=now.weekday()
        )
        starts = [top - timedelta(weeks=i) for i in range(count - 1, -1, -1)]
    else:
        starts = [_month_start(now, i) for i in range(count - 1, -1, -1)]
    return [*starts, now]


def _running(created: list[datetime], ends: list[datetime]) -> list[int]:
    created.sort()
    return [bisect_right(created, end) for end in ends]


def glance(period: str, now: datetime | None = None) -> dict:
    now = local_now(now)
    edges = buckets(period, now)
    ends = edges[1:]
    # UI10-5: counted from when each was first approved (sign-up as a fallback).
    riders = [
        a or c
        for a, c in Rider.objects.filter(status="approved").values_list(
            "approved_at", "created_at"
        )
    ]
    shops = [
        a or c
        for a, c in Shop.objects.filter(status="approved").values_list(
            "approved_at", "created_at"
        )
    ]
    in_range = Order.objects.filter(created_at__gte=edges[0], created_at__lt=now)
    customers = [
        in_range.filter(created_at__gte=a, created_at__lt=b)
        .values("customer")
        .distinct()
        .count()
        for a, b in zip(edges[:-1], ends, strict=True)
    ]
    return {
        "period": period,
        "as_of": now,
        "labels": [_safe_label(period, start) for start in edges[:-1]],
        "riders": _running(riders, ends),
        "customers": customers,
        "shops": _running(shops, ends),
        "customers_total": in_range.values("customer").distinct().count(),
    }


def _safe_label(period: str, start: datetime) -> str:
    # "%-d" is not portable; build the label by hand.
    if period == "hour":
        hour = start.hour % 12 or 12
        return f"{hour} {'AM' if start.hour < 12 else 'PM'}"
    if period == "month":
        return start.strftime("%b %Y")
    return f"{start.strftime('%b')} {start.day}"


class GlanceSerializer(serializers.Serializer):
    period = serializers.ChoiceField(choices=list(PERIODS))
    as_of = serializers.DateTimeField()
    labels = serializers.ListField(child=serializers.CharField())
    riders = serializers.ListField(child=serializers.IntegerField())
    customers = serializers.ListField(child=serializers.IntegerField())
    shops = serializers.ListField(child=serializers.IntegerField())
    customers_total = serializers.IntegerField()


class GlanceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminGlance",
        summary="Riders, customers who ordered and shops over time",
        parameters=[
            OpenApiParameter(
                name="period",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                enum=[*PERIODS],
                description="hour (24), day (30, default), week (12) or month (12).",
            )
        ],
        responses=GlanceSerializer,
    )
    def get(self, request):
        period = request.query_params.get("period", "day")
        if period not in PERIODS:
            raise ValidationError({"period": "One of: hour, day, week, month."})
        key = f"admin-glance:{period}"
        body = cache.get(key)
        if body is None:
            body = GlanceSerializer(glance(period)).data
            cache.set(key, body, 60)
        return Response(body)
