"""UI9-2: the admin orders list, filtered on the server, 50 per page.

Filters: q (order #, customer name or phone, shop), status (comma list),
view (needs_rider | in_progress | delivered | ended), from/to (Manila days),
area, shop, payment, problem (cash case, disputed payment, refund due).
The answer also counts each quick view for the chips.
"""

from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation

from django.db.models import Count, OuterRef, Q, Subquery
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from orders.models import OPEN_STATUSES, Order

STATUSES = {c for c, _ in Order.Status.choices}
ENDED = [
    Order.Status.CANCELLED,
    Order.Status.REJECTED,
    Order.Status.FAILED,
    Order.Status.NOT_COLLECTED,
]
NEEDS_RIDER = Q(needs_dispatch=True, rider__isnull=True, status=Order.Status.READY)
VIEWS = {
    "needs_rider": NEEDS_RIDER,
    "in_progress": Q(status__in=OPEN_STATUSES),
    "delivered": Q(status=Order.Status.DELIVERED),
    "ended": Q(status__in=ENDED),
}
PROBLEM = ~Q(cash_issue="") | Q(
    payment_status__in=[Order.PaymentStatus.DISPUTED, Order.PaymentStatus.REFUND_DUE]
)
MAX_PAGE = 100


def _day(raw: str | None, name: str) -> date | None:
    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError as error:
        raise ValidationError({name: "A date like 2026-12-10."}) from error


def _digits(q: str) -> str | None:
    raw = re.sub(r"[\s\-()+]", "", q)
    if not raw.isdigit() or len(raw) < 4:
        return None
    if raw.startswith("63"):
        raw = raw[2:]
    return raw.lstrip("0") or None


def _money(raw: str | None, name: str) -> Decimal | None:
    if raw in (None, ""):
        return None
    try:
        value = Decimal(raw)
    except InvalidOperation as error:
        raise ValidationError({name: "A peso amount."}) from error
    if not value.is_finite() or value < 0:
        raise ValidationError({name: "A peso amount."})
    return value


def _new_filters(orders, params, zone):
    """UI13-3: rider, Senior/PWD discount, total range, delivered date range."""
    rider = params.get("rider")
    if rider:
        wanted = [v for v in rider.split(",") if v]
        none = "none" in wanted
        try:
            pks = [int(v) for v in wanted if v != "none"]
        except ValueError as error:
            raise ValidationError({"rider": "Rider ids or none."}) from error
        match = Q(rider_id__in=pks)
        if none:
            match |= Q(rider__isnull=True)
        orders = orders.filter(match)
    if params.get("discount") in ("1", "0"):
        orders = orders.filter(senior_pwd=params["discount"] == "1")
    low = _money(params.get("total_min"), "total_min")
    high = _money(params.get("total_max"), "total_max")
    if low is not None and high is not None and low > high:
        raise ValidationError({"total_min": "From is more than To."})
    if low is not None:
        orders = orders.filter(total__gte=low)
    if high is not None:
        orders = orders.filter(total__lte=high)
    start = _day(params.get("delivered_from"), "delivered_from")
    end = _day(params.get("delivered_to"), "delivered_to")
    if start and end and start > end:
        raise ValidationError({"delivered_from": "From is after To."})
    if start:
        orders = orders.filter(
            delivered_at__gte=datetime.combine(start, time.min, zone)
        )
    if end:
        orders = orders.filter(
            delivered_at__lt=datetime.combine(end + timedelta(days=1), time.min, zone)
        )
    return orders


def filtered(params) -> tuple:
    from orders.models import OrderStatusHistory

    delivered = OrderStatusHistory.objects.filter(
        order=OuterRef("pk"), status=Order.Status.DELIVERED
    ).values("changed_at")[:1]
    # UI11-5: extra fields an admin may add as columns.
    orders = Order.objects.select_related("shop", "shop__area", "rider").annotate(
        items_count=Count("items", distinct=True), delivered_at=Subquery(delivered)
    )
    q = (params.get("q") or "").strip()[:80]
    if q:
        match = Q(shop__name__icontains=q) | Q(customer_name__icontains=q)
        number = q.lstrip("#")
        if number.isdigit() and len(number) <= 9:
            match |= Q(pk=int(number))
        digits = _digits(q)
        if digits:
            match |= Q(customer_mobile__contains=digits)
        orders = orders.filter(match)
    if params.get("status"):
        wanted = [s for s in params["status"].split(",") if s]
        if any(s not in STATUSES for s in wanted):
            raise ValidationError({"status": "Unknown status."})
        orders = orders.filter(status__in=wanted)
    zone = timezone.get_current_timezone()
    start, end = _day(params.get("from"), "from"), _day(params.get("to"), "to")
    if start:
        orders = orders.filter(created_at__gte=datetime.combine(start, time.min, zone))
    if end:
        orders = orders.filter(
            created_at__lt=datetime.combine(end + timedelta(days=1), time.min, zone)
        )
    for key, field in (("area", "shop__area_id__in"), ("shop", "shop_id__in")):
        if params.get(key):
            try:
                orders = orders.filter(
                    **{field: [int(v) for v in params[key].split(",")]}
                )
            except ValueError as error:
                raise ValidationError({key: "Ids, separated by commas."}) from error
    if params.get("payment") in ("cod", "online"):
        orders = orders.filter(payment_method=params["payment"])
    if params.get("problem") in ("1", "true"):
        orders = orders.filter(PROBLEM)
    orders = _new_filters(orders, params, zone)
    counts = {name: orders.filter(rule).count() for name, rule in VIEWS.items()}
    view = params.get("view")
    if view:
        if view not in VIEWS:
            raise ValidationError({"view": "Unknown view."})
        orders = orders.filter(VIEWS[view])
    return orders.order_by("-created_at", "-pk"), counts


class BrowseRowSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name")
    area = serializers.CharField(source="shop.area.name")
    needs_rider = serializers.SerializerMethodField()
    rider_name = serializers.SerializerMethodField()
    items_count = serializers.IntegerField(read_only=True)
    delivered_at = serializers.DateTimeField(read_only=True, allow_null=True)

    class Meta:
        model = Order
        fields = [
            "id",
            "created_at",
            "status",
            "shop_name",
            "area",
            "barangay",
            "customer_name",
            "customer_mobile",
            "total",
            "payment_method",
            "needs_rider",
            "rider_name",
            "items_count",
            "senior_pwd",
            "delivered_at",
        ]

    def get_rider_name(self, order) -> str:
        return (order.rider.name or f"Rider {order.rider.pk}") if order.rider else ""

    def get_needs_rider(self, order) -> bool:
        return bool(
            order.needs_dispatch
            and order.rider_id is None
            and order.status == Order.Status.READY
        )


class BrowseViewsSerializer(serializers.Serializer):
    needs_rider = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    delivered = serializers.IntegerField()
    ended = serializers.IntegerField()


class BrowseSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    page_size = serializers.IntegerField()
    views = BrowseViewsSerializer()
    results = BrowseRowSerializer(many=True)


PARAMS = [
    OpenApiParameter(name, str, OpenApiParameter.QUERY, required=False)
    for name in (
        "q",
        "status",
        "view",
        "from",
        "to",
        "area",
        "shop",
        "payment",
        "problem",
        "rider",
        "discount",
        "total_min",
        "total_max",
        "delivered_from",
        "delivered_to",
        "page",
        "page_size",
    )
]


class OrderBrowseView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminBrowseOrders", parameters=PARAMS, responses=BrowseSerializer
    )
    def get(self, request):
        orders, counts = filtered(request.query_params)
        try:
            page = max(1, int(request.query_params.get("page", 1)))
            size = min(MAX_PAGE, max(1, int(request.query_params.get("page_size", 50))))
        except ValueError as error:
            raise ValidationError({"page": "A number."}) from error
        rows = orders[(page - 1) * size : page * size]
        return Response(
            BrowseSerializer(
                {
                    "count": orders.count(),
                    "page": page,
                    "page_size": size,
                    "views": counts,
                    "results": rows,
                }
            ).data
        )
