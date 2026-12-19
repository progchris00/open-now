"""T2: the cash limit before checkout, the shop's own rules and the admin
refusals report."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db.models import Count
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanOrder, IsAdmin, IsMerchant
from audit.log import record
from catalog.models import Shop
from catalog.services import merchant_shop

from . import cod_limits as limits
from .models import Order
from .payments import online_available


class CodLimitSerializer(serializers.Serializer):
    tier = serializers.CharField()
    cod_limit = serializers.DecimalField(max_digits=10, decimal_places=2)
    downpayment_percent = serializers.IntegerField()
    online_available = serializers.BooleanField()
    message = serializers.CharField()


class CodLimitView(APIView):
    permission_classes = [CanOrder]

    @extend_schema(
        operation_id="getMyCodLimit",
        parameters=[OpenApiParameter("shop_id", int, required=True)],
        responses={200: CodLimitSerializer},
    )
    def get(self, request):
        shop = get_object_or_404(Shop, pk=request.query_params.get("shop_id") or 0)
        from settings_store.cache import get_setting

        return Response(
            CodLimitSerializer(
                {
                    "tier": limits.tier_of(request.user),
                    "cod_limit": limits.cod_limit(request.user, shop),
                    "downpayment_percent": int(get_setting("downpayment_percent")),
                    "online_available": online_available(shop),
                    "message": limits.limit_message(request.user, shop),
                }
            ).data
        )


class OrderRulesSerializer(serializers.Serializer):
    max_cod_total = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0"),
        allow_null=True,
        required=False,
    )
    online_required_above = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0"),
        allow_null=True,
        required=False,
    )

    def validate(self, data):
        cap = limits.admin_max()
        for key, value in data.items():
            if value is not None and value > cap:
                raise serializers.ValidationError(
                    {key: f"Must be at most {limits.peso(cap)} (Openow's limit)."}
                )
        return data


class OrderRulesView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getOrderRules", responses={200: OrderRulesSerializer})
    def get(self, request):
        return Response(OrderRulesSerializer(merchant_shop(request.user)).data)

    @extend_schema(
        operation_id="setOrderRules",
        request=OrderRulesSerializer,
        responses={200: OrderRulesSerializer},
    )
    def patch(self, request):
        shop = merchant_shop(request.user)
        if shop is None or shop.owner_id != request.user.pk:
            return Response({"detail": "Only the owner can change this."}, status=403)
        body = OrderRulesSerializer(data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        for key, value in body.validated_data.items():
            setattr(shop, key, value)
        shop.save(update_fields=list(body.validated_data) or None)
        record(
            who=request.user,
            what="shop.order_rules",
            target=shop,
            after={k: str(v) for k, v in body.validated_data.items()},
        )
        return Response(OrderRulesSerializer(shop).data)


class CountRowSerializer(serializers.Serializer):
    name = serializers.CharField()
    count = serializers.IntegerField()


class RefusalsSerializer(serializers.Serializer):
    by_customer = CountRowSerializer(many=True)
    by_shop = CountRowSerializer(many=True)
    by_area = CountRowSerializer(many=True)


class RefusalsReportView(APIView):
    """Refused (failed) and cancelled orders in the last 30 days."""

    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminRefusalsReport", responses={200: RefusalsSerializer}
    )
    def get(self, request):
        rows = Order.objects.filter(
            status__in=[Order.Status.FAILED, Order.Status.CANCELLED],
            created_at__gte=timezone.now() - timedelta(days=30),
        )

        def top(field):
            return [
                {"name": row[field] or "Unknown", "count": row["count"]}
                for row in rows.values(field)
                .annotate(count=Count("pk"))
                .order_by("-count")[:20]
            ]

        return Response(
            RefusalsSerializer(
                {
                    "by_customer": top("customer_mobile"),
                    "by_shop": top("shop__name"),
                    "by_area": top("shop__area__name"),
                }
            ).data
        )
