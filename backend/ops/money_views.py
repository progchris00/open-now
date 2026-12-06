"""AD2 Cash & payments: the admin's daily money check.

Read-only lists and totals worked out on the server from orders and cash
records. Openow holds no customer money; this is a report, not a wallet.
"""

from __future__ import annotations

from datetime import date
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
        parameters=[PAGE_PARAM],
        responses={200: PaymentPageSerializer},
    )
    def get(self, request):
        orders = (
            payments_needing_admin().select_related("shop").order_by("created_at", "pk")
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
            PaymentPageSerializer({"results": results, "next_page": next_page}).data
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


class MoneyReturnsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminMoneyReturns",
        parameters=[PAGE_PARAM],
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
            ReturnPageSerializer({"results": results, "next_page": next_page}).data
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
