"""The merchant's orders board (S2-17.1): the shop's orders and one order.

The customer's number is shown only while the order is active at the shop,
so the shop can call about a large order or a missing item.
"""

from datetime import datetime

from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiResponse, extend_schema, extend_schema_field
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsMerchant
from cash.models import CashRecord
from catalog.hours import local_now

from .changes import ChangeError, propose_change
from .customer_serializers import (
    HistorySerializer,
    OrderChangeSerializer,
    OrderItemSerializer,
    ProposeChangeSerializer,
)
from .models import Order
from .permissions import IsOrderShopMember
from .transitions import TransitionError, accept_deadline, undo_step

# The statuses the shop still has to act on.
AT_SHOP = (
    Order.Status.NEW,
    Order.Status.ACCEPTED,
    Order.Status.PREPARING,
    Order.Status.READY,
)


class DiscountIdBriefSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["senior", "pwd"])
    name_on_id = serializers.CharField()


class MerchantOrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True)
    history = HistorySerializer(source="status_history", many=True)
    changes = OrderChangeSerializer(many=True)
    accept_deadline = serializers.SerializerMethodField()
    customer_mobile = serializers.SerializerMethodField()
    rider_paid = serializers.SerializerMethodField()
    discount_id = serializers.SerializerMethodField()
    has_payment_proof = serializers.SerializerMethodField()
    customer_tier = serializers.SerializerMethodField()
    reward_name = serializers.SerializerMethodField()

    def get_reward_name(self, order) -> str:
        """T3: a free Balik Suki reward to add to the bag."""
        return order.reward.product.name if order.reward_id else ""

    def get_customer_tier(self, order) -> str:
        """T1: a trust signal for the shop."""
        account = (
            getattr(order.customer, "account", None) if order.customer_id else None
        )
        return account.tier if account else "basic"

    def get_has_payment_proof(self, order) -> bool:
        return bool(order.payment_proof)

    class Meta:
        model = Order
        fields = [
            "id",
            "status",
            "items",
            "items_total",
            "delivery_fee",
            "service_fee",
            "discount",
            "discount_percent",
            "total",
            "senior_pwd",
            "discount_id",
            "payment_method",
            "payment_status",
            "online_amount",
            "payment_provider",
            "payment_reference",
            "has_payment_proof",
            "refund_due_at",
            "needs_shop_call",
            "unusual",
            "confirmed_at",
            "customer_name",
            "customer_tier",
            "reward_name",
            "customer_mobile",
            "barangay",
            "street",
            "landmark",
            "delivery_note",
            "created_at",
            "accept_deadline",
            "rider_paid",
            "cash_issue",
            "history",
            "changes",
        ]

    @extend_schema_field(DiscountIdBriefSerializer(allow_null=True))
    def get_discount_id(self, order) -> dict | None:
        """C8: the ID the discount was claimed with, while the shop may see it."""
        from accounts.discount_ids import shop_can_see

        row = order.discount_id_used
        if row is None or not shop_can_see(order):
            return None
        return {"kind": row.kind, "name_on_id": row.name_on_id}

    def get_accept_deadline(self, order) -> datetime:
        return accept_deadline(order)

    def get_rider_paid(self, order) -> bool:
        """The rider paid the shop at pickup (S3-11.1); the shop confirms it.
        P1: an online order is already paid, so a rider taking it is enough."""
        if order.payment_method == "online":
            return order.rider_id is not None
        return CashRecord.objects.filter(
            order=order, type=CashRecord.Type.SHOP_PAYOUT
        ).exists()

    def get_customer_mobile(self, order) -> str | None:
        return order.customer_mobile if order.status in AT_SHOP else None


def shop_orders(user):
    return (
        # C3: the shop sees an order once the customer confirms it.
        Order.objects.filter(
            shop__members__user=user,
            shop__members__active=True,
            confirmed_at__isnull=False,
        )
        .prefetch_related("items", "status_history", "changes__replacement")
        .order_by("-created_at")
    )


class MerchantOrderListView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="listShopOrders",
        responses={200: MerchantOrderSerializer(many=True)},
    )
    def get(self, request):
        today = local_now().replace(hour=0, minute=0, second=0, microsecond=0)
        orders = shop_orders(request.user).filter(
            Q(status__in=AT_SHOP)
            | Q(status=Order.Status.FAILED, returned_at__isnull=True)
            | Q(created_at__gte=today)
        )[:100]
        return Response(MerchantOrderSerializer(orders, many=True).data)


class MerchantOrderDetailView(APIView):
    permission_classes = [IsOrderShopMember]

    @extend_schema(
        operation_id="getShopOrder",
        responses={
            200: MerchantOrderSerializer,
            403: OpenApiResponse(description="Not this shop's order"),
        },
    )
    def get(self, request, id: int):
        order = get_object_or_404(shop_orders(request.user), pk=id)
        return Response(MerchantOrderSerializer(order).data)


class ProposeChangeView(APIView):
    """S3-03.1: the shop marks an item unavailable, maybe with a replacement."""

    permission_classes = [IsOrderShopMember]

    @extend_schema(
        operation_id="proposeOrderChange",
        request=ProposeChangeSerializer,
        responses={
            201: OrderChangeSerializer,
            400: OpenApiResponse(description="Not an item or replacement for it"),
            403: OpenApiResponse(description="Not this shop's order"),
            409: OpenApiResponse(description="Not Accepted, or a change is waiting"),
        },
    )
    def post(self, request, id: int):
        order = get_object_or_404(shop_orders(request.user), pk=id)
        body = ProposeChangeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        try:
            change = propose_change(
                order,
                item_id=data["item"],
                replacement_id=data.get("replacement"),
                note=data.get("note", ""),
                by=request.user,
            )
        except ChangeError as error:
            code = 400 if error.code == "bad_replacement" else 409
            return Response({"code": error.code, "detail": str(error)}, status=code)
        return Response(OrderChangeSerializer(change).data, status=201)


class UndoSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=200)


class UndoOrderStepView(APIView):
    """M9: undo the last step tapped by mistake (within status_undo_minutes)."""

    permission_classes = [IsOrderShopMember]

    @extend_schema(
        operation_id="undoOrderStep",
        request=UndoSerializer,
        responses={
            200: MerchantOrderSerializer,
            400: OpenApiResponse(description="No reason"),
            409: OpenApiResponse(description="Too late or not allowed"),
        },
    )
    def post(self, request, id: int):
        get_object_or_404(shop_orders(request.user), pk=id)
        body = UndoSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            undo_step(
                order_id=id, by=request.user, reason=body.validated_data["reason"]
            )
        except TransitionError as error:
            code = 400 if error.code == "reason_required" else 409
            return Response({"code": error.code, "detail": str(error)}, status=code)
        order = get_object_or_404(shop_orders(request.user), pk=id)
        return Response(MerchantOrderSerializer(order).data)
