"""The rider's offer and current task (S3-09.1), and admin dispatch (S3-10.1).

An offer shows only what the rider needs to decide: the pickup, the drop-off
area, the cash needed and the fee. The customer's name and number appear on
the task only while the delivery is active (S1-11).
"""

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsRider
from orders.customer_serializers import OrderItemSerializer
from orders.models import Order

from .dispatch import (
    RIDER_BUSY,
    OfferError,
    accept_offer,
    assign_rider,
    decline_offer,
    pickup_amount,
)
from .models import Offer, Rider
from .views import own_rider

MONEY = {"max_digits": 10, "decimal_places": 2}
ERROR = OpenApiResponse(description="Refused: {code, detail}")


class OfferSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    order_id = serializers.IntegerField(source="order.pk")
    shop_name = serializers.CharField(source="order.shop.name")
    pickup_barangay = serializers.CharField(source="order.shop.barangay")
    pickup_landmark = serializers.CharField(source="order.shop.landmark")
    dropoff_barangay = serializers.CharField(source="order.barangay")
    cash_needed = serializers.SerializerMethodField()
    fee = serializers.DecimalField(source="order.delivery_fee", **MONEY)
    expires_at = serializers.DateTimeField()

    def get_cash_needed(self, offer) -> str:
        return f"{pickup_amount(offer.order):.2f}"


class CurrentOfferSerializer(serializers.Serializer):
    offer = OfferSerializer(allow_null=True)


class TaskSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name")
    shop_street = serializers.CharField(source="shop.street")
    shop_barangay = serializers.CharField(source="shop.barangay")
    shop_landmark = serializers.CharField(source="shop.landmark")
    shop_lat = serializers.FloatField(source="shop.location.y")
    shop_lng = serializers.FloatField(source="shop.location.x")
    # R2: whether the proof-of-pickup photo is taken.
    has_pickup_photo = serializers.SerializerMethodField()
    # UI11-3: the photo at the door, and whether Delivered waits for it.
    has_delivery_photo = serializers.SerializerMethodField()
    delivery_photo_required = serializers.SerializerMethodField()
    items = OrderItemSerializer(many=True)
    pickup_amount = serializers.SerializerMethodField()
    # P1: what to collect at the door; online orders pay only the fee.
    door_amount = serializers.SerializerMethodField()
    drop_lat = serializers.SerializerMethodField()
    drop_lng = serializers.SerializerMethodField()
    # UI44-2: the customer's unread messages to the rider.
    chat_unread = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "id",
            "chat_unread",
            "status",
            "shop_name",
            "shop_street",
            "shop_barangay",
            "shop_landmark",
            "shop_lat",
            "shop_lng",
            "items",
            "pickup_amount",
            "door_amount",
            "payment_method",
            "delivery_fee",
            "total",
            "bill",
            "change",
            "senior_pwd",
            "customer_name",
            "customer_mobile",
            "barangay",
            "street",
            "landmark",
            "delivery_note",
            "drop_lat",
            "drop_lng",
            "has_pickup_photo",
            "has_delivery_photo",
            "delivery_photo_required",
        ]

    def get_chat_unread(self, order) -> int:
        return order.rider_messages.filter(
            side="customer", read_at__isnull=True
        ).count()

    def get_drop_lat(self, order) -> float | None:
        """The customer's map pin (S4-06.1), when they set one."""
        return order.pin.y if order.pin else None

    def get_drop_lng(self, order) -> float | None:
        return order.pin.x if order.pin else None

    def get_pickup_amount(self, order) -> str:
        return f"{pickup_amount(order):.2f}"

    def get_door_amount(self, order) -> str:
        from .dispatch import door_amount

        return f"{door_amount(order):.2f}"

    def get_has_delivery_photo(self, order) -> bool:
        from .delivery import _has_delivery_photo

        return _has_delivery_photo(order)

    def get_delivery_photo_required(self, order) -> bool:
        from settings_store.cache import get_setting

        return bool(get_setting("delivery_photo_required"))

    def get_has_pickup_photo(self, order) -> bool:
        from .models import PickupPhoto

        return PickupPhoto.objects.filter(order=order).exists()


class CurrentTaskSerializer(serializers.Serializer):
    order = TaskSerializer(allow_null=True)


class AssignSerializer(serializers.Serializer):
    rider = serializers.PrimaryKeyRelatedField(queryset=Rider.objects.all())


class DispatchRowSerializer(serializers.ModelSerializer):
    shop_name = serializers.CharField(source="shop.name")
    area = serializers.IntegerField(source="shop.area_id")

    class Meta:
        model = Order
        fields = [
            "id",
            "status",
            "shop_name",
            "area",
            "barangay",
            "total",
            "needs_dispatch",
            "created_at",
        ]


def refused(error: OfferError) -> Response:
    code = status.HTTP_409_CONFLICT
    if error.code == "not_yours":
        code = status.HTTP_404_NOT_FOUND
    return Response({"code": error.code, "detail": str(error)}, status=code)


class CurrentOfferView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="getRiderOffer", responses={200: CurrentOfferSerializer}
    )
    def get(self, request):
        rider = own_rider(request.user)
        offer = (
            Offer.objects.filter(rider=rider, result=Offer.Result.PENDING)
            .select_related("order__shop")
            .first()
        )
        return Response(CurrentOfferSerializer({"offer": offer}).data)


class _OfferAnswerView(APIView):
    permission_classes = [IsRider]

    def offer(self, request, id: int) -> tuple[Offer, Rider]:
        rider = own_rider(request.user)
        return get_object_or_404(Offer, pk=id, rider=rider), rider


class AcceptOfferView(_OfferAnswerView):
    @extend_schema(
        operation_id="acceptRiderOffer",
        request=None,
        responses={200: CurrentTaskSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        offer, rider = self.offer(request, id)
        try:
            order = accept_offer(offer, rider)
        except OfferError as error:
            return refused(error)
        return Response(CurrentTaskSerializer({"order": order}).data)


class DeclineOfferView(_OfferAnswerView):
    @extend_schema(
        operation_id="declineRiderOffer",
        request=None,
        responses={200: CurrentOfferSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        offer, rider = self.offer(request, id)
        try:
            decline_offer(offer, rider)
        except OfferError as error:
            return refused(error)
        return Response(CurrentOfferSerializer({"offer": None}).data)


class CurrentTaskView(APIView):
    permission_classes = [IsRider]

    @extend_schema(operation_id="getRiderTask", responses={200: CurrentTaskSerializer})
    def get(self, request):
        rider = own_rider(request.user)
        order = (
            Order.objects.filter(RIDER_BUSY, rider=rider)
            .select_related("shop")
            .prefetch_related("items")
            .first()
        )
        return Response(CurrentTaskSerializer({"order": order}).data)


class AdminDispatchView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminDispatchList",
        responses={200: DispatchRowSerializer(many=True)},
    )
    def get(self, request):
        orders = (
            Order.objects.filter(
                rider__isnull=True,
                status__in=(
                    Order.Status.ACCEPTED,
                    Order.Status.PREPARING,
                    Order.Status.READY,
                ),
            )
            .select_related("shop")
            .order_by("-needs_dispatch", "created_at")[:200]
        )
        return Response(DispatchRowSerializer(orders, many=True).data)


class AdminAssignView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminAssignRider",
        request=AssignSerializer,
        responses={200: DispatchRowSerializer, 409: ERROR},
    )
    def post(self, request, id: int):
        get_object_or_404(Order, pk=id)
        body = AssignSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            order = assign_rider(id, body.validated_data["rider"], by=request.user)
        except OfferError as error:
            return refused(error)
        return Response(DispatchRowSerializer(order).data)


class RouteSerializer(serializers.Serializer):
    enabled = serializers.BooleanField()
    available = serializers.BooleanField()
    line = serializers.ListField(
        child=serializers.ListField(child=serializers.FloatField())
    )
    distance_km = serializers.CharField()
    minutes = serializers.IntegerField(allow_null=True)
    reason = serializers.CharField(allow_blank=True)


class RouteView(APIView):
    """RD1: the road to the shop or the customer, from our own router."""

    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderRoute",
        parameters=[
            OpenApiParameter("to", str, required=True, enum=["shop", "customer"]),
            OpenApiParameter("lat", float, required=False),
            OpenApiParameter("lng", float, required=False),
        ],
        responses={200: RouteSerializer},
    )
    def get(self, request, id: int):
        from .dispatch import RIDER_BUSY
        from .routing import route

        rider = own_rider(request.user)
        order = get_object_or_404(
            Order.objects.filter(RIDER_BUSY).select_related("shop"), pk=id, rider=rider
        )
        to = request.query_params.get("to")
        if to not in ("shop", "customer"):
            return Response(
                {"to": ["shop or customer"]}, status=status.HTTP_400_BAD_REQUEST
            )
        position = None
        try:
            lat = float(request.query_params["lat"])
            lng = float(request.query_params["lng"])
            if -90 <= lat <= 90 and -180 <= lng <= 180:
                position = (lng, lat)
        except KeyError, ValueError:
            position = None
        return Response(RouteSerializer(route(order, to, position)).data)
