"""UI8-5: figures an admin builds from safe, allow-listed pieces.

A figure is a measure, optional filters (area, shop, payment method, order
status), a period and an optional comparison. Each is one aggregate query
over allow-listed fields; nothing the admin types reaches SQL except ids and
choice values that are checked first. At most 12 per admin; values are
cached for 60 s.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from decimal import Decimal

from django.core.cache import cache
from django.db.models import Count, Min, Q, Sum
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import AdminFigure
from accounts.permissions import IsAdmin
from billing.models import BillPayment, MonthlyBill
from catalog.hours import local_now
from orders.models import Order
from riders.models import Rider

from .stats import STOPPED, _delivery_minutes

# key: (label, kind, panels)
MEASURES: dict[str, tuple[str, str, tuple[str, ...]]] = {
    "orders": ("Number of orders", "count", ("figures",)),
    "sales": ("Sales (delivered)", "money", ("figures", "cash")),
    "avg_order_value": ("Average order value", "money", ("figures",)),
    "delivery_minutes": ("Delivery time (average)", "minutes", ("figures",)),
    "cancelled_share": ("Cancelled or failed", "percent", ("figures",)),
    "customers": ("Customers who ordered", "count", ("figures",)),
    "new_customers": ("New customers", "count", ("figures",)),
    "riders_online": ("Riders online (now)", "count", ("figures",)),
    "cash_with_riders": ("Cash with riders (now)", "money", ("figures", "cash")),
    "bills_collected": ("Bills collected", "money", ("cash",)),
    "bills_open": ("Bills still open (now)", "money", ("cash",)),
    "refunds": ("Refunds", "money", ("cash",)),
}
PERIODS = ["today", "yesterday", "this_week", "this_month", "last_7", "last_30"]
COMPARES = ["none", "last_week", "previous"]
PAYMENT = [c for c, _ in Order.PaymentMethod.choices]
STATUSES = [c for c, _ in Order.Status.choices]
MAX_FIGURES = 12


def window(period: str, now: datetime) -> tuple[datetime, datetime]:
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if period == "today":
        return midnight, now
    if period == "yesterday":
        return midnight - timedelta(days=1), midnight
    if period == "this_week":
        return midnight - timedelta(days=now.weekday()), now
    if period == "this_month":
        return midnight.replace(day=1), now
    days = 7 if period == "last_7" else 30
    return now - timedelta(days=days), now


def earlier(period: str, compare: str, start, end) -> tuple[datetime, datetime] | None:
    if compare == "last_week":
        return start - timedelta(days=7), end - timedelta(days=7)
    if compare == "previous":
        return start - (end - start), start
    return None


def _orders(filters: dict):
    query = Order.objects.all()
    if filters.get("area"):
        query = query.filter(shop__area_id__in=filters["area"])
    if filters.get("shop"):
        query = query.filter(shop_id=filters["shop"])
    if filters.get("payment_method"):
        query = query.filter(payment_method=filters["payment_method"])
    if filters.get("status"):
        query = query.filter(status__in=filters["status"])
    return query


def measure(key: str, filters: dict, start, end) -> Decimal | float | int | None:
    orders = _orders(filters).filter(created_at__gte=start, created_at__lt=end)
    if key == "orders":
        return orders.count()
    if key == "sales":
        return orders.filter(status=Order.Status.DELIVERED).aggregate(t=Sum("total"))[
            "t"
        ] or Decimal("0.00")
    if key == "avg_order_value":
        row = orders.filter(status=Order.Status.DELIVERED).aggregate(
            t=Sum("total"), n=Count("id")
        )
        return (row["t"] / row["n"]).quantize(Decimal("0.01")) if row["n"] else None
    if key == "delivery_minutes":
        return _delivery_minutes(orders)
    if key == "cancelled_share":
        row = orders.aggregate(
            n=Count("id"), s=Count("id", filter=Q(status__in=STOPPED))
        )
        return round(row["s"] / row["n"], 3) if row["n"] else None
    if key == "customers":
        return orders.values("customer").distinct().count()
    if key == "new_customers":
        return (
            _orders(filters)
            .values("customer")
            .annotate(first=Min("created_at"))
            .filter(first__gte=start, first__lt=end)
            .count()
        )
    riders = Rider.objects.filter(online=True)
    if filters.get("area"):
        riders = riders.filter(area_id__in=filters["area"])
    if key == "riders_online":
        return riders.count()
    if key == "cash_with_riders":
        return riders.aggregate(t=Sum("cash_on_hand"))["t"] or Decimal("0.00")
    bills = MonthlyBill.objects.all()
    if filters.get("area"):
        bills = bills.filter(shop__area_id__in=filters["area"])
    if filters.get("shop"):
        bills = bills.filter(shop_id=filters["shop"])
    if key == "bills_collected":
        return BillPayment.objects.filter(
            bill__in=bills, paid_at__gte=start, paid_at__lt=end
        ).aggregate(t=Sum("amount"))["t"] or Decimal("0.00")
    if key == "bills_open":
        return bills.filter(status=MonthlyBill.Status.OPEN).aggregate(t=Sum("total"))[
            "t"
        ] or Decimal("0.00")
    if key == "refunds":
        return _orders(filters).filter(
            payment_status=Order.PaymentStatus.REFUNDED,
            refund_due_at__gte=start,
            refund_due_at__lt=end,
        ).aggregate(t=Sum("total"))["t"] or Decimal("0.00")
    raise ValueError(key)


def value_of(spec: dict, now: datetime | None = None) -> dict:
    now = local_now(now)
    start, end = window(spec["period"], now)
    before = earlier(spec["period"], spec.get("compare", "none"), start, end)
    return {
        "value": measure(spec["measure"], spec.get("filters") or {}, start, end),
        "previous": measure(spec["measure"], spec.get("filters") or {}, *before)
        if before
        else None,
        "kind": MEASURES[spec["measure"]][1],
    }


class FiltersSerializer(serializers.Serializer):
    area = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=False, max_length=50
    )
    shop = serializers.IntegerField(min_value=1, required=False)
    payment_method = serializers.ChoiceField(choices=PAYMENT, required=False)
    status = serializers.ListField(
        child=serializers.ChoiceField(choices=STATUSES), required=False
    )

    def to_internal_value(self, data):
        unknown = set(data or {}) - set(self.fields)
        if unknown:
            raise serializers.ValidationError(
                f"Unknown filter: {', '.join(sorted(unknown))}."
            )
        return super().to_internal_value(data)


class FigureSerializer(serializers.ModelSerializer):
    panel = serializers.ChoiceField(choices=["figures", "cash"])
    measure = serializers.ChoiceField(choices=list(MEASURES))
    period = serializers.ChoiceField(choices=PERIODS)
    compare = serializers.ChoiceField(choices=COMPARES, required=False)
    filters = FiltersSerializer(required=False)
    name = serializers.CharField(min_length=2, max_length=40)

    class Meta:
        model = AdminFigure
        fields = [
            "id",
            "name",
            "panel",
            "measure",
            "filters",
            "period",
            "compare",
            "warn_above",
            "warn_below",
        ]
        read_only_fields = ["id"]

    def validate(self, attrs):
        measure_key = attrs.get("measure", getattr(self.instance, "measure", None))
        panel = attrs.get("panel", getattr(self.instance, "panel", "figures"))
        if measure_key and panel not in MEASURES[measure_key][2]:
            raise serializers.ValidationError(
                {"measure": "This measure can't go in that panel."}
            )
        return attrs


class FigureValueSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    value = serializers.JSONField(allow_null=True)
    previous = serializers.JSONField(allow_null=True)
    kind = serializers.ChoiceField(choices=["count", "money", "minutes", "percent"])


def _spec(figure: AdminFigure) -> dict:
    return {
        "measure": figure.measure,
        "filters": figure.filters,
        "period": figure.period,
        "compare": figure.compare,
    }


def _json(result: dict) -> dict:
    to = lambda v: str(v) if isinstance(v, Decimal) else v  # noqa: E731
    return {**result, "value": to(result["value"]), "previous": to(result["previous"])}


class FigureListView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminFigures", responses=FigureSerializer(many=True))
    def get(self, request):
        rows = AdminFigure.objects.filter(owner=request.user)
        return Response(FigureSerializer(rows, many=True).data)

    @extend_schema(
        operation_id="adminCreateFigure",
        request=FigureSerializer,
        responses=FigureSerializer,
    )
    def post(self, request):
        if AdminFigure.objects.filter(owner=request.user).count() >= MAX_FIGURES:
            return Response(
                {
                    "detail": f"Up to {MAX_FIGURES} figures. Delete one first."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        body = FigureSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        figure = body.save(owner=request.user)
        return Response(FigureSerializer(figure).data, status=status.HTTP_201_CREATED)


class FigureDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminUpdateFigure",
        request=FigureSerializer,
        responses=FigureSerializer,
    )
    def patch(self, request, id: int):
        figure = get_object_or_404(AdminFigure, pk=id, owner=request.user)
        body = FigureSerializer(figure, data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        return Response(FigureSerializer(body.save()).data)

    @extend_schema(operation_id="adminDeleteFigure", responses={204: None})
    def delete(self, request, id: int):
        get_object_or_404(AdminFigure, pk=id, owner=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FigureValuesView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminFigureValues", responses=FigureValueSerializer(many=True)
    )
    def get(self, request):
        key = f"admin-figure-values:{request.user.pk}"
        rows = cache.get(key)
        ids = list(
            AdminFigure.objects.filter(owner=request.user).values_list(
                "pk", "measure", "filters", "period", "compare"
            )
        )
        signature = repr(ids)
        if rows is None or rows[0] != signature:
            values = [
                {
                    "id": pk,
                    **_json(
                        value_of(
                            {"measure": m, "filters": f, "period": p, "compare": c}
                        )
                    ),
                }
                for pk, m, f, p, c in ids
            ]
            rows = (signature, values)
            cache.set(key, rows, 60)
        return Response(rows[1])


class FigurePreviewView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminPreviewFigure",
        request=FigureSerializer,
        responses=FigureValueSerializer,
    )
    def post(self, request):
        body = FigureSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        return Response(_json(value_of(body.validated_data)))
