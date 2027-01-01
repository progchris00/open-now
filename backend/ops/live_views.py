"""UI5-1: data the admin pages lacked.

- GET /api/admin/live-map: open orders (the shop's pin and the drop-off
  rounded to about 110 m, so the map never shows a customer's exact door)
  and riders online whose location is fresh (10 minutes).
- GET /api/admin/reports/daily and /api/admin/reports/daily.csv: one row per
  day (Asia/Manila) for the report chart and the export.
"""

from __future__ import annotations

import csv
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from orders.models import OPEN_STATUSES, Order
from riders.models import Rider

FRESH = timedelta(minutes=10)
# Three decimals of a degree: about 110 m.
DROP_OFF_PLACES = 3
MAX_DAYS = 366


class LiveOrderSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    status = serializers.CharField()
    shop = serializers.CharField()
    shop_lat = serializers.FloatField()
    shop_lng = serializers.FloatField()
    drop_lat = serializers.FloatField(allow_null=True)
    drop_lng = serializers.FloatField(allow_null=True)
    has_rider = serializers.BooleanField()


class LiveRiderSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    lat = serializers.FloatField()
    lng = serializers.FloatField()
    seen_at = serializers.DateTimeField()
    busy = serializers.BooleanField()


class LiveMapSerializer(serializers.Serializer):
    orders = LiveOrderSerializer(many=True)
    riders = LiveRiderSerializer(many=True)
    riders_online = serializers.IntegerField()


def live_map() -> dict:
    orders = []
    for order in (
        Order.objects.filter(status__in=OPEN_STATUSES)
        .select_related("shop")
        .order_by("created_at")[:300]
    ):
        pin = order.pin
        orders.append(
            {
                "id": order.pk,
                "status": order.status,
                "shop": order.shop.name,
                "shop_lat": order.shop.location.y,
                "shop_lng": order.shop.location.x,
                "drop_lat": round(pin.y, DROP_OFF_PLACES) if pin else None,
                "drop_lng": round(pin.x, DROP_OFF_PLACES) if pin else None,
                "has_rider": order.rider_id is not None,
            }
        )
    online = Rider.objects.filter(online=True)
    fresh = online.filter(
        location__isnull=False, location_at__gte=timezone.now() - FRESH
    )
    # UI84-9c: on a delivery = holds an order that is still open.
    busy = set(
        Order.objects.filter(
            status__in=OPEN_STATUSES, rider__in=fresh[:300]
        ).values_list("rider_id", flat=True)
    )
    riders = [
        {
            "id": r.pk,
            "name": r.name or f"Rider {r.pk}",
            "lat": r.location.y,
            "lng": r.location.x,
            "seen_at": r.location_at,
            "busy": r.pk in busy,
        }
        for r in fresh[:300]
    ]
    return {"orders": orders, "riders": riders, "riders_online": online.count()}


class LiveMapView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminLiveMap", responses={200: LiveMapSerializer})
    def get(self, request):
        return Response(LiveMapSerializer(live_map()).data)


class DailyQuerySerializer(serializers.Serializer):
    start = serializers.DateField()
    end = serializers.DateField()
    area = serializers.IntegerField(required=False, min_value=1)

    def validate(self, data):
        if data["end"] < data["start"]:
            raise serializers.ValidationError("The end comes before the start.")
        if (data["end"] - data["start"]).days >= MAX_DAYS:
            raise serializers.ValidationError(f"At most {MAX_DAYS} days.")
        return data


class DailyRowSerializer(serializers.Serializer):
    day = serializers.DateField()
    orders = serializers.IntegerField()
    delivered = serializers.IntegerField()
    cancelled = serializers.IntegerField()
    sales = serializers.DecimalField(max_digits=12, decimal_places=2)


def daily_rows(start: date, end: date, area_id: int | None = None) -> list[dict]:
    zone = ZoneInfo(settings.TIME_ZONE)
    orders = Order.objects.filter(
        created_at__gte=datetime.combine(start, time.min, tzinfo=zone),
        created_at__lt=datetime.combine(end + timedelta(days=1), time.min, tzinfo=zone),
    )
    if area_id:
        orders = orders.filter(shop__area_id=area_id)
    done = Q(status=Order.Status.DELIVERED)
    stopped = Q(
        status__in=[
            Order.Status.CANCELLED,
            Order.Status.REJECTED,
            Order.Status.FAILED,
            Order.Status.NOT_COLLECTED,
        ]
    )
    found = {
        row["day"]: row
        for row in orders.annotate(day=TruncDate("created_at", tzinfo=zone))
        .values("day")
        .annotate(
            orders=Count("id"),
            delivered=Count("id", filter=done),
            cancelled=Count("id", filter=stopped),
            sales=Sum("total", filter=done),
        )
    }
    rows = []
    day = start
    while day <= end:
        row = found.get(day, {})
        rows.append(
            {
                "day": day,
                "orders": row.get("orders", 0),
                "delivered": row.get("delivered", 0),
                "cancelled": row.get("cancelled", 0),
                "sales": row.get("sales") or Decimal("0.00"),
            }
        )
        day += timedelta(days=1)
    return rows


class DailyReportView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReportDaily",
        parameters=[DailyQuerySerializer],
        responses={200: DailyRowSerializer(many=True)},
    )
    def get(self, request):
        query = DailyQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        data = query.validated_data
        return Response(
            DailyRowSerializer(
                daily_rows(data["start"], data["end"], data.get("area")), many=True
            ).data
        )


class DailyReportCsvView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReportDailyCsv",
        parameters=[DailyQuerySerializer],
        responses={(200, "text/csv"): OpenApiResponse(response=OpenApiTypes.STR)},
    )
    def get(self, request):
        query = DailyQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        data = query.validated_data
        reply = HttpResponse(content_type="text/csv; charset=utf-8")
        reply["Content-Disposition"] = (
            f'attachment; filename="openow-report-{data["start"]}-to-{data["end"]}.csv"'
        )
        writer = csv.writer(reply)
        writer.writerow(["day", "orders", "delivered", "cancelled", "sales"])
        for row in daily_rows(data["start"], data["end"], data.get("area")):
            writer.writerow(
                [
                    row["day"].isoformat(),
                    row["orders"],
                    row["delivered"],
                    row["cancelled"],
                    f"{row['sales']:.2f}",
                ]
            )
        return reply
