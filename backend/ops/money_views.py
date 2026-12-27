"""AD2 Cash & payments: the admin's daily money check.

Read-only lists and totals worked out on the server from orders and cash
records. Openow holds no customer money; this is a report, not a wallet.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db.models import Q, Sum
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from cash.models import CashRecord
from orders.models import Order

PAGE = 50
ZERO = Decimal("0.00")


def page_of(request, queryset):
    try:
        number = max(1, int(request.query_params.get("page", 1)))
    except ValueError:
        number = 1
    start = (number - 1) * PAGE
    rows = list(queryset[start : start + PAGE + 1])
    return rows[:PAGE], (number + 1 if len(rows) > PAGE else None)


PAGE_PARAM = OpenApiParameter("page", int, required=False)
# UI22-1: find by order number ("#123" or "123") or shop name.
Q_PARAM = OpenApiParameter("q", str, required=False)


# UI49: the day the order was placed, Manila days, both ends included.
FROM_PARAM = OpenApiParameter("from", str, required=False, description="YYYY-MM-DD")
TO_PARAM = OpenApiParameter("to", str, required=False, description="YYYY-MM-DD")


def placed_between(request, orders):
    from ops.order_browse import _day

    zone = timezone.get_current_timezone()
    start = _day(request.query_params.get("from"), "from")
    end = _day(request.query_params.get("to"), "to")
    if start:
        orders = orders.filter(created_at__gte=datetime.combine(start, time.min, zone))
    if end:
        orders = orders.filter(
            created_at__lt=datetime.combine(end + timedelta(days=1), time.min, zone)
        )
    return orders


def searched(request, orders):
    q = (request.query_params.get("q") or "").strip().lstrip("#")
    if not q:
        return orders
    if q.isdigit():
        return orders.filter(Q(pk=int(q)) | Q(shop__name__icontains=q))
    return orders.filter(shop__name__icontains=q)


class PaymentRowSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    shop_name = serializers.CharField()
    total = serializers.DecimalField(max_digits=10, decimal_places=2)
    status = serializers.CharField()
    payment_status = serializers.CharField()
    problem = serializers.ChoiceField(["late_check", "not_received", "refund_due"])
    payment_due_at = serializers.DateTimeField(allow_null=True)
    refund_due_at = serializers.DateTimeField(allow_null=True)
    created_at = serializers.DateTimeField()


class PaymentPageSerializer(serializers.Serializer):
    results = PaymentRowSerializer(many=True)
    next_page = serializers.IntegerField(allow_null=True)
    # UI22-1: every matching row, not just this page.
    count = serializers.IntegerField()


PROBLEM = {
    Order.PaymentStatus.AWAITING: "late_check",
    Order.PaymentStatus.DISPUTED: "not_received",
    Order.PaymentStatus.REFUND_DUE: "refund_due",
}


def payments_needing_admin():
    """Online payments past the shop's check, disputed, or with a refund due."""
    return Order.objects.filter(payment_method=Order.PaymentMethod.ONLINE).filter(
        Q(
            payment_status=Order.PaymentStatus.AWAITING,
            payment_due_at__lt=timezone.now(),
        )
        | Q(
            payment_status__in=[
                Order.PaymentStatus.DISPUTED,
                Order.PaymentStatus.REFUND_DUE,
            ]
        )
    )


class MoneyPaymentsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminMoneyPayments",
        parameters=[PAGE_PARAM, Q_PARAM, FROM_PARAM, TO_PARAM],
        responses={200: PaymentPageSerializer},
    )
    def get(self, request):
        orders = searched(
            request,
            placed_between(request, payments_needing_admin())
            .select_related("shop")
            .order_by("created_at", "pk"),
        )
        rows, next_page = page_of(request, orders)
        results = [
            {
                "id": order.pk,
                "shop_name": order.shop.name,
                "total": order.total,
                "status": order.status,
                "payment_status": order.payment_status,
                "problem": PROBLEM[order.payment_status],
                "payment_due_at": order.payment_due_at,
                "refund_due_at": order.refund_due_at,
                "created_at": order.created_at,
            }
            for order in rows
        ]
        return Response(
            PaymentPageSerializer(
                {"results": results, "next_page": next_page, "count": orders.count()}
            ).data
        )


class ReturnRowSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    shop_name = serializers.CharField()
    items_total = serializers.DecimalField(max_digits=10, decimal_places=2)
    return_fee = serializers.DecimalField(max_digits=10, decimal_places=2)
    created_at = serializers.DateTimeField()


class ReturnPageSerializer(serializers.Serializer):
    results = ReturnRowSerializer(many=True)
    next_page = serializers.IntegerField(allow_null=True)
    count = serializers.IntegerField()


class MoneyReturnsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminMoneyReturns",
        parameters=[PAGE_PARAM, Q_PARAM, FROM_PARAM, TO_PARAM],
        responses={200: ReturnPageSerializer},
    )
    def get(self, request):
        orders = (
            Order.objects.filter(status=Order.Status.FAILED, returned_at__isnull=True)
            .select_related("shop")
            .annotate(
                fee=Sum(
                    "cash_records__amount",
                    filter=Q(cash_records__type=CashRecord.Type.RETURN_FEE),
                )
            )
            .order_by("created_at", "pk")
        )
        orders = placed_between(request, searched(request, orders))
        rows, next_page = page_of(request, orders)
        results = [
            {
                "id": order.pk,
                "shop_name": order.shop.name,
                "items_total": order.items_total,
                "return_fee": order.fee or ZERO,
                "created_at": order.created_at,
            }
            for order in rows
        ]
        return Response(
            ReturnPageSerializer(
                {"results": results, "next_page": next_page, "count": orders.count()}
            ).data
        )


class TotalsSerializer(serializers.Serializer):
    date = serializers.DateField()
    cash_collected = serializers.DecimalField(max_digits=12, decimal_places=2)
    paid_to_shops = serializers.DecimalField(max_digits=12, decimal_places=2)
    delivery_fees = serializers.DecimalField(max_digits=12, decimal_places=2)
    return_fees = serializers.DecimalField(max_digits=12, decimal_places=2)
    openow_fees = serializers.DecimalField(max_digits=12, decimal_places=2)
    delivered_orders = serializers.IntegerField()


def day_totals(day: date) -> dict:
    records = CashRecord.objects.filter(created_at__date=day)

    def total(kind) -> Decimal:
        return records.filter(type=kind).aggregate(s=Sum("amount"))["s"] or ZERO

    T = CashRecord.Type
    delivered = Order.objects.filter(
        status=Order.Status.DELIVERED, created_at__date=day
    )
    return {
        "date": day,
        "cash_collected": total(T.CUSTOMER_PAYMENT) - total(T.CHANGE),
        "paid_to_shops": total(T.SHOP_PAYOUT),
        "delivery_fees": total(T.DELIVERY_PAYMENT),
        "return_fees": total(T.RETURN_FEE),
        "openow_fees": delivered.aggregate(s=Sum("service_fee"))["s"] or ZERO,
        "delivered_orders": delivered.count(),
    }


class MoneyTotalsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminMoneyTotals",
        parameters=[OpenApiParameter("date", str, required=False)],
        responses={200: TotalsSerializer},
    )
    def get(self, request):
        try:
            day = date.fromisoformat(request.query_params["date"])
        except KeyError, ValueError:
            day = timezone.localdate()
        return Response(TotalsSerializer(day_totals(day)).data)


class MoneySummarySerializer(serializers.Serializer):
    cash_problems = serializers.IntegerField()
    payments_to_check = serializers.IntegerField()
    returns_waiting = serializers.IntegerField()
    cash_with_riders = serializers.DecimalField(max_digits=12, decimal_places=2)
    collected_today = serializers.DecimalField(max_digits=12, decimal_places=2)


class MoneySummaryView(APIView):
    """UI22-1: the Cash & payments tiles, in one call."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminMoneySummary", responses={200: MoneySummarySerializer}
    )
    def get(self, request):
        from riders.models import Rider

        from .services import cash_cases

        return Response(
            MoneySummarySerializer(
                {
                    "cash_problems": cash_cases().count(),
                    "payments_to_check": payments_needing_admin().count(),
                    "returns_waiting": Order.objects.filter(
                        status=Order.Status.FAILED, returned_at__isnull=True
                    ).count(),
                    # Everything riders hold, online or not.
                    "cash_with_riders": Rider.objects.aggregate(t=Sum("cash_on_hand"))[
                        "t"
                    ]
                    or ZERO,
                    "collected_today": day_totals(timezone.localdate())[
                        "cash_collected"
                    ],
                }
            ).data
        )


class OrdersSummarySerializer(serializers.Serializer):
    orders_today = serializers.IntegerField()
    same_day_last_week = serializers.IntegerField()
    needs_rider = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    delivered_today = serializers.IntegerField()
    ended_today = serializers.IntegerField()


class OrdersSummaryView(APIView):
    """UI25-3: the Orders tiles: today (Manila) and what is open right now."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminOrdersSummary", responses={200: OrdersSummarySerializer}
    )
    def get(self, request):
        from datetime import timedelta

        from .order_browse import ENDED, VIEWS

        today = timezone.localdate()
        placed_today = Order.objects.filter(created_at__date=today)
        return Response(
            OrdersSummarySerializer(
                {
                    "orders_today": placed_today.count(),
                    "same_day_last_week": Order.objects.filter(
                        created_at__date=today - timedelta(days=7)
                    ).count(),
                    "needs_rider": Order.objects.filter(VIEWS["needs_rider"]).count(),
                    "in_progress": Order.objects.filter(VIEWS["in_progress"]).count(),
                    "delivered_today": placed_today.filter(
                        status=Order.Status.DELIVERED
                    ).count(),
                    "ended_today": placed_today.filter(status__in=ENDED).count(),
                }
            ).data
        )
