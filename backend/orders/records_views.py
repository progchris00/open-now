"""The merchant's Records page and CSV download (M5)."""

from django.http import HttpResponse
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsMerchant
from cash.models import CashRecord
from catalog.services import require_role
from shops.views import own_shop_or_404

from .models import Order
from .records import (
    Filters,
    RecordsError,
    as_csv,
    days,
    page_of,
    shop_cash,
    shop_orders,
    totals,
)

MONEY = {"max_digits": 10, "decimal_places": 2}


class RecordsQuerySerializer(serializers.Serializer):
    # "from" is a Python keyword: the field is renamed below.
    start = serializers.DateField(required=False)
    to = serializers.DateField(required=False)
    status = serializers.ChoiceField(
        choices=[("", "Any"), *Order.Status.choices], required=False, default=""
    )
    page = serializers.IntegerField(required=False, default=1, min_value=1)

    def get_fields(self):
        fields = super().get_fields()
        fields["from"] = fields.pop("start")
        return fields


class RecordTotalsSerializer(serializers.Serializer):
    orders = serializers.IntegerField()
    delivered = serializers.IntegerField()
    items_sold = serializers.IntegerField()
    sales = serializers.DecimalField(**MONEY)
    cash_received = serializers.DecimalField(**MONEY)
    refunds = serializers.DecimalField(**MONEY)
    return_fees = serializers.DecimalField(**MONEY)


class RecordDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    orders = serializers.IntegerField()
    delivered = serializers.IntegerField()
    items_sold = serializers.IntegerField()
    sales = serializers.DecimalField(**MONEY)
    cash_received = serializers.DecimalField(**MONEY)


class RecordOrderSerializer(serializers.ModelSerializer):
    items = serializers.IntegerField(source="item_count")

    class Meta:
        model = Order
        fields = [
            "id",
            "created_at",
            "status",
            "customer_name",
            "items",
            "items_total",
            "discount",
            "total",
        ]


class RecordCashSerializer(serializers.ModelSerializer):
    class Meta:
        model = CashRecord
        fields = [
            "id",
            "order",
            "type",
            "amount",
            "from_party",
            "to_party",
            "created_at",
        ]


class RecordsSerializer(serializers.Serializer):
    start = serializers.DateField()
    to = serializers.DateField()
    status = serializers.CharField(allow_blank=True)
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    pages = serializers.IntegerField()
    totals = RecordTotalsSerializer()
    days = RecordDaySerializer(many=True)
    orders = RecordOrderSerializer(many=True)
    cash = RecordCashSerializer(many=True)

    def get_fields(self):
        fields = super().get_fields()
        fields["from"] = fields.pop("start")
        return fields


def _filters(request) -> tuple[Filters | None, int, Response | None]:
    query = RecordsQuerySerializer(data=request.query_params)
    query.is_valid(raise_exception=True)
    data = query.validated_data
    try:
        filters = Filters.parse(data.get("from"), data.get("to"), data["status"])
    except RecordsError as error:
        return None, 1, Response({"detail": str(error)}, status=400)
    return filters, data["page"], None


class MerchantRecordsView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="merchantRecords",
        parameters=[RecordsQuerySerializer],
        responses={200: RecordsSerializer, 400: OpenApiResponse()},
    )
    def get(self, request):
        require_role(request.user, "manager")
        shop = own_shop_or_404(request.user)
        filters, page, refused = _filters(request)
        if refused:
            return refused
        orders, count, pages = page_of(shop_orders(shop, filters), page)
        body = {
            "from": filters.start,
            "to": filters.end,
            "status": filters.status,
            "count": count,
            "page": min(page, pages),
            "pages": pages,
            "totals": totals(shop, filters),
            "days": days(shop, filters),
            "orders": orders,
            "cash": list(shop_cash(shop, filters)[:200]),
        }
        return Response(RecordsSerializer(body).data)


class MerchantRecordsCsvView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="merchantRecordsCsv",
        parameters=[RecordsQuerySerializer],
        responses={
            (200, "text/csv"): OpenApiResponse(response=OpenApiTypes.STR),
            400: OpenApiResponse(),
        },
    )
    def get(self, request):
        require_role(request.user, "manager")
        shop = own_shop_or_404(request.user)
        filters, _, refused = _filters(request)
        if refused:
            return refused
        name = f"openow-records-{filters.start}-to-{filters.end}.csv"
        return HttpResponse(
            as_csv(shop_orders(shop, filters)),
            content_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{name}"'},
        )
