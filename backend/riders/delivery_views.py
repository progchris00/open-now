"""Rider pickup, collection and Delivered; the shop's Received and cash
problem (S3-11.1 to S3-14.1). The rules live in riders.delivery."""

from decimal import Decimal

from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsRider
from orders.models import Order
from orders.permissions import IsOrderShopMember

from .delivery import (
    DeliveryError,
    cash_issue,
    collect,
    deliver,
    pay_shop,
    shop_received,
)
from .dispatch import pickup_amount
from .views import own_rider

MONEY = {"max_digits": 10, "decimal_places": 2}
ERROR = OpenApiResponse(description="Refused: {code, detail}")


class StepSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    status = serializers.CharField()
    pickup_amount = serializers.DecimalField(**MONEY)
    total = serializers.DecimalField(**MONEY)
    cash_issue = serializers.CharField()


class CollectRequestSerializer(serializers.Serializer):
    amount_received = serializers.DecimalField(**MONEY, min_value=0)


class CollectSerializer(StepSerializer):
    change = serializers.DecimalField(**MONEY)


class CashIssueSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)


def step(order: Order, **extra) -> dict:
    return {
        "id": order.pk,
        "status": order.status,
        "pickup_amount": pickup_amount(order),
        "total": order.total,
        "cash_issue": order.cash_issue,
        **extra,
    }


def refused(error: DeliveryError) -> Response:
    code = (
        status.HTTP_404_NOT_FOUND
        if error.code == "not_yours"
        else status.HTTP_409_CONFLICT
    )
    return Response({"code": error.code, "detail": str(error)}, status=code)


class PickupView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderPayShop",
        request=None,
        responses={200: StepSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        try:
            order = pay_shop(id, own_rider(request.user))
        except (DeliveryError, Order.DoesNotExist) as error:
            return refused(error if isinstance(error, DeliveryError) else _missing())
        return Response(StepSerializer(step(order)).data)


class CollectView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderCollect",
        request=CollectRequestSerializer,
        responses={200: CollectSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        body = CollectRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            change = collect(
                id,
                own_rider(request.user),
                Decimal(body.validated_data["amount_received"]),
            )
        except (DeliveryError, Order.DoesNotExist) as error:
            return refused(error if isinstance(error, DeliveryError) else _missing())
        order = Order.objects.get(pk=id)
        return Response(CollectSerializer(step(order, change=change)).data)


class DeliveredView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderDelivered",
        request=None,
        responses={200: StepSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        try:
            order = deliver(id, own_rider(request.user))
        except (DeliveryError, Order.DoesNotExist) as error:
            return refused(error if isinstance(error, DeliveryError) else _missing())
        return Response(StepSerializer(step(order)).data)


class ReceivedView(APIView):
    permission_classes = [IsOrderShopMember]

    @extend_schema(
        operation_id="shopReceivedCash",
        request=None,
        responses={200: StepSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        try:
            order = shop_received(id, by=request.user)
        except DeliveryError as error:
            return refused(error)
        return Response(StepSerializer(step(order)).data)


class CashIssueView(APIView):
    permission_classes = [IsOrderShopMember]

    @extend_schema(
        operation_id="shopCashIssue",
        request=CashIssueSerializer,
        responses={200: StepSerializer},
    )
    def post(self, request, id: int):
        body = CashIssueSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        order = cash_issue(id, body.validated_data["reason"], by=request.user)
        return Response(StepSerializer(step(order)).data)


def _missing() -> DeliveryError:
    return DeliveryError("not_yours", "This is not your order.")
