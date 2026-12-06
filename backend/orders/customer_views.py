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

from accounts.discount_ids import DiscountIdError, usable_id
from accounts.permissions import CanOrder, account_of
from core.turnstile import TURNSTILE_PARAMETER, requires_turnstile

from .cancel import CancelError, cancel_by_customer
from .changes import ChangeError, approve_change, decline_change
from .codes import CodeError, confirm_with_code, resend_after, resend_code
from .customer_serializers import (
    IDEMPOTENCY_HEADER_HELP,
    CancelSerializer,
    DeclineChangeSerializer,
    OrderCodeErrorSerializer,
    OrderCodeSerializer,
    OrderSerializer,
    OrderSummarySerializer,
    PlacementErrorSerializer,
    PlaceOrderSerializer,
    QuoteRequestSerializer,
    QuoteSerializer,
    ResendCodeSerializer,
    cart_lines,
    pin_of,
)
from .models import Order
from .services import (
    KeyReused,
    LimitRefused,
    PlacementError,
    delivery_km,
    place_order,
    quote,
    undeliverable_reason,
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
    permission_classes = [CanOrder]

    @extend_schema(
        operation_id="listMyOrders",
        parameters=[
            OpenApiParameter(
                "group",
                str,
                enum=["active", "delivered", "cancelled", "to_review"],
                required=False,
            ),
            OpenApiParameter("before", int, required=False),
        ],
        responses={200: OrderSummarySerializer(many=True)},
    )
    def get(self, request):
        """C9: one tab of the Orders page, 20 a page (older with ?before=)."""
        from reviews.services import group

        orders = customer_orders(request.user).order_by("-pk")
        name = request.query_params.get("group", "")
        if name:
            orders = group(orders, name)
        before = request.query_params.get("before", "")
        if before.isdigit():
            orders = orders.filter(pk__lt=int(before))
        return Response(
            OrderSummarySerializer(orders[: 20 if name else 50], many=True).data
        )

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
        discount_id = None
        if body.validated_data["senior_pwd"] and not already_placed(request):
            try:
                discount_id = usable_id(
                    request.user, body.validated_data.get("discount_id")
                )
            except DiscountIdError as error:
                return refused(PlacementError(str(error), field="discount_id"))
        try:
            shop = quote(lines).shop
            pin = pin_of(body.validated_data)
            distance = delivery_km(shop, pin)
            reason = undeliverable_reason(shop, pin, distance)
            if reason:
                raise PlacementError(reason, field="pin")
            expected = body.validated_data.get("expected_total")
            if expected is not None and not already_placed(request):
                now = quote(
                    lines, pin=pin, senior_pwd=body.validated_data["senior_pwd"]
                ).totals.total
                if now != expected:
                    return refused(
                        PlacementError(
                            f"The total changed to ₱{now:,.2f}. Check it and "
                            "place the order again.",
                            field="total_changed",
                        ),
                        status.HTTP_409_CONFLICT,
                    )
            order, created = place_order(
                customer=request.user,
                lines=lines,
                distance_km=distance,
                bill=Decimal(body.validated_data["bill"]),
                payment_method=body.validated_data["payment_method"],
                downpayment=body.validated_data["downpayment"],
                reward_id=body.validated_data.get("reward_id"),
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
        if created and discount_id is not None:
            Order.objects.filter(pk=order.pk).update(discount_id_used=discount_id)
        order = customer_orders(request.user).get(pk=order.pk)
        return Response(
            OrderSerializer(order).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class OrderDetailView(APIView):
    permission_classes = [CanOrder]

    @extend_schema(
        operation_id="getMyOrder",
        responses={200: OrderSerializer, 404: OpenApiResponse(description="Not yours")},
    )
    def get(self, request, id: int):
        order = get_object_or_404(customer_orders(request.user), pk=id)
        return Response(OrderSerializer(order).data)


class CancelOrderView(APIView):
    permission_classes = [CanOrder]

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


def code_refused(error: CodeError) -> Response:
    body = {"code": error.code, "detail": str(error)}
    if error.tries_left is not None:
        body["tries_left"] = error.tries_left
    return Response(body, status=error.status)


CODE_REFUSED = OpenApiResponse(response=OrderCodeErrorSerializer)


class ConfirmOrderView(APIView):
    """C3: the customer confirms the order with the texted code."""

    permission_classes = [CanOrder]

    @extend_schema(
        operation_id="confirmMyOrder",
        request=OrderCodeSerializer,
        responses={
            200: OrderSerializer,
            400: CODE_REFUSED,
            404: OpenApiResponse(),
            410: CODE_REFUSED,
            429: CODE_REFUSED,
        },
    )
    def post(self, request, id: int):
        body = OrderCodeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            confirm_with_code(id, request.user, body.validated_data["code"])
        except Order.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        except CodeError as error:
            return code_refused(error)
        order = customer_orders(request.user).get(pk=id)
        return Response(OrderSerializer(order).data)


class ResendOrderCodeView(APIView):
    """C3: text a new code (at most every otp_resend_seconds)."""

    permission_classes = [CanOrder]

    @extend_schema(
        operation_id="resendMyOrderCode",
        request=None,
        responses={
            200: ResendCodeSerializer,
            404: OpenApiResponse(),
            409: CODE_REFUSED,
            410: CODE_REFUSED,
            429: CODE_REFUSED,
        },
    )
    def post(self, request, id: int):
        try:
            order = resend_code(id, request.user)
        except Order.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        except CodeError as error:
            return code_refused(error)
        return Response(
            ResendCodeSerializer({"resend_after": resend_after(order)}).data
        )


def change_refused(error: ChangeError) -> Response:
    return Response(
        {"code": error.code, "detail": str(error)}, status=status.HTTP_409_CONFLICT
    )


class ApproveChangeView(APIView):
    """S3-03.1: the customer takes the shop's change."""

    permission_classes = [CanOrder]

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

    permission_classes = [CanOrder]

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
