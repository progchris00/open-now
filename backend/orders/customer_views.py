"""Customer order endpoints (S2-08.1 quote, S2-12 place, read).

The views parse the request and map refusals to HTTP codes; pricing,
limits and placing live in orders.services. The delivery distance is worked
out here from the shop and the customer's pin, never taken from the client.
"""

from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsCustomer, account_of
from core.turnstile import TURNSTILE_PARAMETER, requires_turnstile
from settings_store.cache import get_setting

from .cancel import CancelError, cancel_by_customer
from .changes import ChangeError, approve_change, decline_change
from .customer_serializers import (
    IDEMPOTENCY_HEADER_HELP,
    CancelSerializer,
    DeclineChangeSerializer,
    OrderSerializer,
    OrderSummarySerializer,
    PlacementErrorSerializer,
    PlaceOrderSerializer,
    QuoteRequestSerializer,
    QuoteSerializer,
    cart_lines,
    pin_of,
)
from .models import Order
from .services import (
    KeyReused,
    LimitRefused,
    PlacementError,
    confirm_order,
    delivery_km,
    place_order,
    quote,
)

REFUSED = OpenApiResponse(response=PlacementErrorSerializer)


def refused(error: PlacementError, code=status.HTTP_400_BAD_REQUEST) -> Response:
    return Response({"field": error.field, "detail": str(error)}, status=code)


def already_placed(request) -> bool:
    """A retry of an order placed with this Idempotency-Key: its Turnstile
    token was already spent, so the replay skips the check (S2-02.1)."""
    key = request.headers.get("Idempotency-Key", "")
    return (
        bool(key)
        and Order.objects.filter(customer=request.user, idempotency_key=key).exists()
    )


def customer_orders(user):
    return (
        Order.objects.filter(customer=user)
        .select_related("shop", "rider__user__account")
        .prefetch_related("items", "status_history", "changes__replacement")
    )


class QuoteView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="quoteOrder",
        request=QuoteRequestSerializer,
        responses={200: QuoteSerializer, 400: REFUSED},
    )
    def post(self, request):
        body = QuoteRequestSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            result = quote(
                cart_lines(body.validated_data),
                pin=pin_of(body.validated_data),
                senior_pwd=body.validated_data["senior_pwd"],
            )
        except PlacementError as error:
            return refused(error)
        return Response(QuoteSerializer(result).data)


class OrderListView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(
        operation_id="listMyOrders", responses={200: OrderSummarySerializer(many=True)}
    )
    def get(self, request):
        orders = customer_orders(request.user)[:50]
        return Response(OrderSummarySerializer(orders, many=True).data)

    @extend_schema(
        operation_id="placeOrder",
        request=PlaceOrderSerializer,
        parameters=[
            OpenApiParameter(
                "Idempotency-Key",
                str,
                location=OpenApiParameter.HEADER,
                required=True,
                description=IDEMPOTENCY_HEADER_HELP,
            ),
            TURNSTILE_PARAMETER,
        ],
        responses={
            201: OrderSerializer,
            200: OrderSerializer,
            400: REFUSED,
            409: REFUSED,
        },
    )
    @requires_turnstile(skip=already_placed)
    def post(self, request):
        key = request.headers.get("Idempotency-Key", "")
        if not key:
            return refused(
                PlacementError(
                    "Send an Idempotency-Key header.", field="idempotency_key"
                )
            )
        body = PlaceOrderSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        lines = cart_lines(body.validated_data)
        try:
            shop = quote(lines).shop
            order, created = place_order(
                customer=request.user,
                lines=lines,
                distance_km=delivery_km(shop, pin_of(body.validated_data)),
                bill=Decimal(body.validated_data["bill"]),
                payment_method=get_setting("payment_method"),
                idempotency_key=key,
                senior_pwd=body.validated_data["senior_pwd"],
                delivery=body.delivery(account_of(request.user).mobile),
            )
        except LimitRefused as error:
            return refused(error, status.HTTP_409_CONFLICT)
        except PlacementError as error:
            return refused(error)
        except KeyReused as error:
            return Response(
                {"field": "idempotency_key", "detail": str(error)},
                status=status.HTTP_409_CONFLICT,
            )
        order = customer_orders(request.user).get(pk=order.pk)
        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class OrderDetailView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(
        operation_id="getMyOrder",
        responses={200: OrderSerializer, 404: OpenApiResponse(description="Not yours")},
    )
    def get(self, request, id: int):
        order = get_object_or_404(customer_orders(request.user), pk=id)
        return Response(OrderSerializer(order).data)


class CancelOrderView(APIView):
    permission_classes = [IsCustomer]

    @extend_schema(
        operation_id="cancelMyOrder",
        request=CancelSerializer,
        responses={200: OrderSerializer, 404: OpenApiResponse(), 409: REFUSED},
    )
    def post(self, request, id: int):
        body = CancelSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            cancel_by_customer(id, request.user, body.validated_data.get("reason", ""))
        except Order.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        except CancelError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_409_CONFLICT,
            )
        order = customer_orders(request.user).get(pk=id)
        return Response(OrderSerializer(order).data)


class ConfirmOrderView(APIView):
    """S3-02.1: the customer confirms an unusual order."""

    permission_classes = [IsCustomer]

    @extend_schema(
        operation_id="confirmMyOrder",
        request=None,
        responses={200: OrderSerializer, 404: OpenApiResponse()},
    )
    def post(self, request, id: int):
        try:
            confirm_order(id, request.user)
        except Order.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        order = customer_orders(request.user).get(pk=id)
        return Response(OrderSerializer(order).data)


def change_refused(error: ChangeError) -> Response:
    return Response(
        {"code": error.code, "detail": str(error)}, status=status.HTTP_409_CONFLICT
    )


class ApproveChangeView(APIView):
    """S3-03.1: the customer takes the shop's change."""

    permission_classes = [IsCustomer]

    @extend_schema(
        operation_id="approveOrderChange",
        request=None,
        responses={200: OrderSerializer, 404: OpenApiResponse(), 409: REFUSED},
    )
    def post(self, request, id: int, cid: int):
        try:
            approve_change(id, cid, request.user)
        except ObjectDoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        except ChangeError as error:
            return change_refused(error)
        return Response(OrderSerializer(customer_orders(request.user).get(pk=id)).data)


class DeclineChangeView(APIView):
    """S3-03.1: the customer refuses the change (the item is removed, or the
    order cancelled for free)."""

    permission_classes = [IsCustomer]

    @extend_schema(
        operation_id="declineOrderChange",
        request=DeclineChangeSerializer,
        responses={200: OrderSerializer, 404: OpenApiResponse(), 409: REFUSED},
    )
    def post(self, request, id: int, cid: int):
        body = DeclineChangeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            decline_change(id, cid, request.user, cancel=body.validated_data["cancel"])
        except ObjectDoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        except ChangeError as error:
            return change_refused(error)
        return Response(OrderSerializer(customer_orders(request.user).get(pk=id)).data)
