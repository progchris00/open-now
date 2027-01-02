"""Rider pickup, collection and Delivered; the shop's Received and cash
problem (S3-11.1 to S3-14.1). The rules live in riders.delivery."""

from decimal import Decimal

from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsMerchant, IsRider
from core.idempotency import IDEMPOTENCY_PARAMETER, idempotent
from orders.models import Order
from orders.permissions import IsOrderShopMember

from .delivery import (
    FAIL_REASONS,
    DeliveryError,
    cash_issue,
    collect,
    deliver,
    fail_delivery,
    pay_shop,
    return_received,
    shop_received,
)
from .dispatch import door_amount, pickup_amount
from .views import own_rider

MONEY = {"max_digits": 10, "decimal_places": 2}
ERROR = OpenApiResponse(description="Refused: {code, detail}")


class StepSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    status = serializers.CharField()
    pickup_amount = serializers.DecimalField(**MONEY)
    total = serializers.DecimalField(**MONEY)
    # P1: what the customer pays at the door (the fee only for online orders).
    door_amount = serializers.DecimalField(**MONEY)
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
        "door_amount": door_amount(order),
        "cash_issue": order.cash_issue,
        **extra,
    }


def refused(error: DeliveryError) -> Response:
    code = {
        "not_yours": status.HTTP_404_NOT_FOUND,
        "not_yet": status.HTTP_400_BAD_REQUEST,
    }.get(error.code, status.HTTP_409_CONFLICT)
    return Response({"code": error.code, "detail": str(error)}, status=code)


class PickupView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderPayShop",
        parameters=[IDEMPOTENCY_PARAMETER],
        request=None,
        responses={200: StepSerializer, 409: ERROR},
    )
    @idempotent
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
        parameters=[IDEMPOTENCY_PARAMETER],
        request=CollectRequestSerializer,
        responses={200: CollectSerializer, 409: ERROR},
    )
    @idempotent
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
        parameters=[IDEMPOTENCY_PARAMETER],
        request=None,
        responses={200: StepSerializer, 409: ERROR},
    )
    @idempotent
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


class FailSerializer(serializers.Serializer):
    reason = serializers.ChoiceField(choices=[(r, r) for r in FAIL_REASONS])
    calls = serializers.IntegerField(min_value=0, max_value=50)
    waited_minutes = serializers.IntegerField(min_value=0, max_value=600)


class FailView(APIView):
    """S4-02.1: the customer is unreachable, refused or short on cash."""

    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderFailDelivery",
        parameters=[IDEMPOTENCY_PARAMETER],
        request=FailSerializer,
        responses={200: StepSerializer, 400: ERROR, 409: ERROR},
    )
    @idempotent
    def post(self, request, id: int):
        body = FailSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            order = fail_delivery(id, own_rider(request.user), **body.validated_data)
        except (DeliveryError, Order.DoesNotExist) as error:
            return refused(error if isinstance(error, DeliveryError) else _missing())
        return Response(StepSerializer(step(order)).data)


class ReturnReceivedView(APIView):
    """S4-04.1: the shop takes the items back and refunds the rider."""

    permission_classes = [IsOrderShopMember]

    @extend_schema(
        operation_id="shopReturnReceived",
        request=None,
        responses={200: StepSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        try:
            order = return_received(id, by=request.user)
        except DeliveryError as error:
            return refused(error)
        return Response(StepSerializer(step(order)).data)


def _missing() -> DeliveryError:
    return DeliveryError("not_yours", "This is not your order.")


class PickupPhotoUploadSerializer(serializers.Serializer):
    photo = serializers.FileField()


class PickupPhotoResultSerializer(serializers.Serializer):
    has_pickup_photo = serializers.BooleanField()


class PickupPhotoView(APIView):
    """R2: the rider's proof-of-pickup photo, after the shop confirms."""

    permission_classes = [IsRider]
    parser_classes = [MultiPartParser]

    @extend_schema(
        operation_id="riderPickupPhoto",
        request={"multipart/form-data": PickupPhotoUploadSerializer},
        responses={
            200: PickupPhotoResultSerializer,
            400: ERROR,
            404: ERROR,
            409: ERROR,
        },
    )
    def post(self, request, id: int):
        from catalog.photos import PhotoError

        from .delivery import save_pickup_photo

        body = PickupPhotoUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            save_pickup_photo(id, own_rider(request.user), body.validated_data["photo"])
        except PhotoError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Order.DoesNotExist:
            return Response(status=status.HTTP_404_NOT_FOUND)
        except DeliveryError as error:
            return refused(error)
        return Response({"has_pickup_photo": True})


def pickup_photo_file(order: Order, viewer) -> FileResponse:
    """A5: the proof photo, private; every open is audited."""
    from audit.log import record
    from core.private_files import private_file

    from .models import PickupPhoto

    photo = PickupPhoto.objects.filter(order=order).first()
    if photo is None or not photo.image:
        raise Http404("No pickup photo yet.")
    record(who=viewer, what="order.pickup_photo_viewed", target=order)
    return private_file(photo.image)


PHOTO_FILE = {
    (200, "image/*"): OpenApiResponse(description="The proof-of-pickup photo"),
    404: OpenApiResponse(description="No such order or no photo yet"),
}


class AdminPickupPhotoView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminPickupPhoto", responses=PHOTO_FILE)
    def get(self, request, id: int):
        return pickup_photo_file(get_object_or_404(Order, pk=id), request.user)


class MerchantPickupPhotoView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="merchantPickupPhoto", responses=PHOTO_FILE)
    def get(self, request, id: int):
        return pickup_photo_file(
            get_object_or_404(
                Order,
                pk=id,
                shop__members__user=request.user,
                shop__members__active=True,
            ),
            request.user,
        )


class DeliveryPhotoResultSerializer(serializers.Serializer):
    has_delivery_photo = serializers.BooleanField()


class DeliveryPhotoView(APIView):
    """UI11-3: the rider's photo of the package at the door."""

    permission_classes = [IsRider]
    parser_classes = [MultiPartParser]

    @extend_schema(
        operation_id="riderDeliveryPhoto",
        request={"multipart/form-data": PickupPhotoUploadSerializer},
        responses={
            200: DeliveryPhotoResultSerializer,
            400: ERROR,
            404: ERROR,
            409: ERROR,
        },
    )
    def post(self, request, id: int):
        from catalog.photos import PhotoError

        from .delivery import save_delivery_photo

        body = PickupPhotoUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            save_delivery_photo(
                id, own_rider(request.user), body.validated_data["photo"]
            )
        except PhotoError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Order.DoesNotExist:
            return refused(_missing())
        except DeliveryError as error:
            return refused(error)
        return Response({"has_delivery_photo": True})


class AdminDeliveryPhotoView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminDeliveryPhoto", responses=PHOTO_FILE)
    def get(self, request, id: int):
        from audit.log import record
        from core.private_files import private_file

        from .models import DeliveryPhoto

        order = get_object_or_404(Order, pk=id)
        photo = DeliveryPhoto.objects.filter(order=order).first()
        if photo is None or not photo.image:
            raise Http404("No delivery photo yet.")
        record(who=request.user, what="order.delivery_photo_viewed", target=order)
        return private_file(photo.image)


class MarkDeliveredSerializer(serializers.Serializer):
    reason = serializers.CharField(min_length=3, max_length=300)


class AdminMarkDeliveredView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminMarkDelivered",
        request=MarkDeliveredSerializer,
        responses={200: StepSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        from .delivery import admin_mark_delivered

        body = MarkDeliveredSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            order = admin_mark_delivered(
                id, request.user, body.validated_data["reason"]
            )
        except Order.DoesNotExist:
            return refused(_missing())
        except DeliveryError as error:
            return refused(error)
        return Response(StepSerializer(step(order)).data)
