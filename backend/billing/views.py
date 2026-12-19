"""Bills for merchants (S3-15.1) and admins (S4-05.1)."""

from datetime import date
from decimal import Decimal

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsMerchant
from catalog.hours import local_now
from catalog.services import require_role
from orders.models import Order
from shops.views import own_shop_or_404

from .models import MonthlyBill
from .services import record_payment, subscription_for, usage

MONEY = {"max_digits": 10, "decimal_places": 2}


class BillSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name", read_only=True)
    paid = serializers.DecimalField(**MONEY, read_only=True)
    balance = serializers.DecimalField(**MONEY, read_only=True)

    class Meta:
        model = MonthlyBill
        fields = [
            "id",
            "shop",
            "shop_name",
            "month",
            "subscription",
            "delivered_orders",
            "fees",
            "total",
            "paid",
            "balance",
            "due_date",
            "status",
        ]


class ThisMonthSerializer(serializers.Serializer):
    month = serializers.DateField()
    subscription = serializers.DecimalField(**MONEY)
    delivered_orders = serializers.IntegerField()
    fees = serializers.DecimalField(**MONEY)


class MerchantBillsSerializer(serializers.Serializer):
    bills = BillSerializer(many=True)
    this_month = ThisMonthSerializer()


class PaymentSerializer(serializers.Serializer):
    amount = serializers.DecimalField(**MONEY, min_value=Decimal("0.01"))
    receipt_number = serializers.CharField(max_length=60)
    coordinator = serializers.CharField(max_length=120)


class MerchantBillsView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="getMerchantBills", responses={200: MerchantBillsSerializer}
    )
    def get(self, request):
        require_role(request.user, "owner")
        shop = own_shop_or_404(request.user)
        month = local_now().date().replace(day=1)
        used = usage(shop, month)
        body = {
            "bills": shop.bills.prefetch_related("payments")[:24],
            "this_month": {
                "month": month,
                "subscription": subscription_for(shop, month),
                "delivered_orders": used.delivered_orders,
                "fees": used.fees,
            },
        }
        return Response(MerchantBillsSerializer(body).data)


class AdminBillsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminListBills",
        parameters=[OpenApiParameter("month", date, required=False)],
        responses={200: BillSerializer(many=True)},
    )
    def get(self, request):
        bills = MonthlyBill.objects.select_related("shop").prefetch_related("payments")
        month = request.query_params.get("month")
        if month:
            bills = bills.filter(month=month)
        return Response(BillSerializer(bills[:500], many=True).data)


class AdminBillPaymentView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRecordBillPayment",
        request=PaymentSerializer,
        responses={201: BillSerializer},
    )
    def post(self, request, id: int):
        bill = get_object_or_404(MonthlyBill, pk=id)
        body = PaymentSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        record_payment(bill, by=request.user, **body.validated_data)
        bill = MonthlyBill.objects.prefetch_related("payments").get(pk=id)
        return Response(BillSerializer(bill).data, status=status.HTTP_201_CREATED)


def _month(request) -> date:
    from .income import last_full_month

    try:
        return date.fromisoformat(request.query_params["month"]).replace(day=1)
    except KeyError, ValueError:
        return last_full_month()


class IncomeRowSerializer(serializers.Serializer):
    shop_id = serializers.IntegerField()
    shop_name = serializers.CharField()
    delivered_orders = serializers.IntegerField()
    income = serializers.DecimalField(max_digits=12, decimal_places=2)
    discounts = serializers.DecimalField(max_digits=12, decimal_places=2)
    online_income = serializers.DecimalField(max_digits=12, decimal_places=2)
    cash_income = serializers.DecimalField(max_digits=12, decimal_places=2)
    fees_owed = serializers.DecimalField(max_digits=12, decimal_places=2)
    bill_id = serializers.IntegerField(allow_null=True)
    bill_status = serializers.CharField(allow_null=True)
    due_date = serializers.DateField(allow_null=True)


class IncomeTotalsSerializer(serializers.Serializer):
    delivered_orders = serializers.IntegerField()
    income = serializers.DecimalField(max_digits=14, decimal_places=2)
    discounts = serializers.DecimalField(max_digits=14, decimal_places=2)
    online_income = serializers.DecimalField(max_digits=14, decimal_places=2)
    cash_income = serializers.DecimalField(max_digits=14, decimal_places=2)
    fees_owed = serializers.DecimalField(max_digits=14, decimal_places=2)
    # UI22-2: the month's bills (tiles and Show counts).
    billed = serializers.DecimalField(max_digits=14, decimal_places=2)
    collected = serializers.DecimalField(max_digits=14, decimal_places=2)
    still_open = serializers.DecimalField(max_digits=14, decimal_places=2)
    shops_billed = serializers.IntegerField()
    overdue_count = serializers.IntegerField()
    open_count = serializers.IntegerField()
    paid_count = serializers.IntegerField()


class IncomeSerializer(serializers.Serializer):
    month = serializers.DateField()
    so_far = serializers.BooleanField()
    rows = IncomeRowSerializer(many=True)
    totals = IncomeTotalsSerializer()


CSV_HEADER = [
    "Shop",
    "Delivered orders",
    "Income",
    "Discounts",
    "Online",
    "Cash",
    "Fees owed",
    "Bill status",
    "Due date",
]


class AdminIncomeView(APIView):
    """AD3: every shop's income for a month next to what it owes."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopIncome",
        parameters=[
            OpenApiParameter("month", date, required=False),
            OpenApiParameter("export", str, required=False, enum=["csv"]),
        ],
        responses={200: IncomeSerializer},
    )
    def get(self, request):
        import csv

        from django.http import HttpResponse

        from .income import income_rows

        month = _month(request)
        data = IncomeSerializer(income_rows(month)).data
        if request.query_params.get("export") != "csv":
            return Response(data)
        reply = HttpResponse(content_type="text/csv; charset=utf-8")
        reply["Content-Disposition"] = (
            f'attachment; filename="openow-income-{month:%Y-%m}.csv"'
        )
        writer = csv.writer(reply)
        writer.writerow(CSV_HEADER)
        for row in data["rows"]:
            writer.writerow(
                [
                    row["shop_name"],
                    row["delivered_orders"],
                    row["income"],
                    row["discounts"],
                    row["online_income"],
                    row["cash_income"],
                    row["fees_owed"],
                    row["bill_status"] or "",
                    row["due_date"] or "",
                ]
            )
        return reply


class IncomeOrderSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = [
            "id",
            "created_at",
            "items_total",
            "discount",
            "service_fee",
            "payment_method",
        ]


class AdminIncomeOrdersView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopIncomeOrders",
        parameters=[OpenApiParameter("month", date, required=False)],
        responses={200: IncomeOrderSerializer(many=True)},
    )
    def get(self, request, shop_id: int):
        from .income import shop_orders

        rows = shop_orders(_month(request), shop_id)[:1000]
        return Response(IncomeOrderSerializer(rows, many=True).data)
