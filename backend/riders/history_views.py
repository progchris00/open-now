"""UI39-4: the rider's order history, an order's detail and its photos.

Only the rider's own finished orders; another rider's is 404 (never 403, so
it doesn't say the order exists). The customer's name, phone and street are
never returned after delivery: only the barangay and landmark.
"""

from __future__ import annotations

from django.http import Http404
from drf_spectacular.utils import (
    OpenApiParameter,
    OpenApiResponse,
    extend_schema,
    extend_schema_field,
)
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsRider
from orders.models import Order

from .dispatch import door_amount, pickup_amount
from .history import EarningsError, detail_of, history
from .views import own_rider

MONEY = {"max_digits": 10, "decimal_places": 2}


class HistoryRowSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    status = serializers.CharField()
    created_at = serializers.DateTimeField()
    shop_name = serializers.CharField(source="shop.name")
    pickup_barangay = serializers.CharField(source="shop.barangay")
    dropoff_barangay = serializers.CharField(source="barangay")
    fee = serializers.DecimalField(source="delivery_fee", **MONEY)
    payment_method = serializers.CharField()


class HistoryTotalsSerializer(serializers.Serializer):
    orders = serializers.IntegerField()
    fees = serializers.DecimalField(**MONEY)


class HistoryPageSerializer(serializers.Serializer):
    results = HistoryRowSerializer(many=True)
    next_before = serializers.IntegerField(allow_null=True)
    totals = HistoryTotalsSerializer()


class TimelineStepSerializer(serializers.Serializer):
    status = serializers.CharField()
    changed_at = serializers.DateTimeField()


class HistoryDetailSerializer(HistoryRowSerializer):
    pickup_landmark = serializers.CharField(source="shop.landmark")
    dropoff_landmark = serializers.CharField(source="landmark")
    pickup_amount = serializers.SerializerMethodField()
    door_amount = serializers.SerializerMethodField()
    return_fee = serializers.DecimalField(**MONEY)
    has_pickup_photo = serializers.SerializerMethodField()
    has_delivery_photo = serializers.SerializerMethodField()
    timeline = serializers.SerializerMethodField()

    def get_pickup_amount(self, order) -> str:
        return f"{pickup_amount(order):.2f}"

    def get_door_amount(self, order) -> str:
        return f"{door_amount(order):.2f}"

    def get_has_pickup_photo(self, order) -> bool:
        return bool(getattr(getattr(order, "pickup_photo", None), "image", None))

    def get_has_delivery_photo(self, order) -> bool:
        return bool(getattr(getattr(order, "delivery_photo", None), "image", None))

    @extend_schema_field(TimelineStepSerializer(many=True))
    def get_timeline(self, order):
        steps = sorted(
            order.status_history.all(), key=lambda step: (step.changed_at, step.pk)
        )
        return TimelineStepSerializer([s for s in steps if not s.undo], many=True).data


def _date(raw: str | None):
    from datetime import date

    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError as error:
        raise EarningsError("Use dates like 2026-12-01.") from error


class RiderOrdersView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderOrders",
        parameters=[
            OpenApiParameter(
                "status", str, required=False, enum=["delivered", "returned"]
            ),
            OpenApiParameter("start", str, required=False, description="YYYY-MM-DD"),
            OpenApiParameter("end", str, required=False, description="YYYY-MM-DD"),
            OpenApiParameter("payment", str, required=False, enum=["cash", "online"]),
            OpenApiParameter(
                "q", str, required=False, description="Shop name or order number"
            ),
            OpenApiParameter("before", int, required=False),
        ],
        responses={200: HistoryPageSerializer, 400: OpenApiResponse()},
    )
    def get(self, request):
        params = request.query_params
        before = params.get("before", "")
        try:
            page = history(
                own_rider(request.user),
                status=params.get("status", ""),
                start=_date(params.get("start")),
                end=_date(params.get("end")),
                payment=params.get("payment", ""),
                q=params.get("q", "")[:80],
                before=int(before) if before.isdigit() else None,
            )
        except EarningsError as error:
            return Response(
                {"code": "bad_range", "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(HistoryPageSerializer(page).data)


class RiderOrderDetailView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderOrderDetail", responses={200: HistoryDetailSerializer}
    )
    def get(self, request, id: int):
        try:
            order = detail_of(own_rider(request.user), id)
        except Order.DoesNotExist as error:
            raise Http404 from error
        return Response(HistoryDetailSerializer(order).data)


class RiderOrderPhotoView(APIView):
    permission_classes = [IsRider]

    @extend_schema(
        operation_id="riderOrderPhoto",
        responses={(200, "image/*"): OpenApiResponse(description="The photo")},
    )
    def get(self, request, id: int, kind: str):
        from core.private_files import private_file

        from .models import DeliveryPhoto, PickupPhoto

        model = {"pickup": PickupPhoto, "delivery": DeliveryPhoto}.get(kind)
        if model is None:
            raise Http404
        try:
            order = detail_of(own_rider(request.user), id)
        except Order.DoesNotExist as error:
            raise Http404 from error
        photo = model.objects.filter(order=order).first()
        if photo is None or not photo.image:
            raise Http404("No photo.")
        return private_file(photo.image)
