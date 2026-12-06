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
