"""A3: the admin's service areas: list, add, change (radius, center, on/off)."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.areas import AreaError, create_area, delete_area, preview, update_area
from catalog.models import Area
from pricing.models import Barangay

FEES = ("delivery_base_fee", "delivery_per_km", "delivery_min_fee")


class AdminAreaSerializer(serializers.ModelSerializer):
    lat = serializers.FloatField(source="center.y", read_only=True)
    lng = serializers.FloatField(source="center.x", read_only=True)
    shops = serializers.SerializerMethodField()
    barangays = serializers.SerializerMethodField()

    class Meta:
        model = Area
        fields = [
            "id",
            "name",
            "province",
            "lat",
            "lng",
            "radius_km",
            "delivery_base_fee",
            "delivery_per_km",
            "delivery_min_fee",
            "active",
            "paused",
            "pause_reason",
            "shops",
            "barangays",
        ]

    def get_shops(self, area) -> int:
        return area.shops.exclude(status="disabled").count()

    def get_barangays(self, area) -> list[str]:
        return list(area.barangays.values_list("name", flat=True))


class AreaInputSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    province = serializers.CharField(max_length=120)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)
    radius_km = serializers.DecimalField(
        max_digits=6, decimal_places=2, min_value=0.5, max_value=100
    )
    delivery_base_fee = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=0,
        max_value=500,
        required=False,
        allow_null=True,
    )
    delivery_per_km = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=0,
        max_value=100,
        required=False,
        allow_null=True,
    )
    delivery_min_fee = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        min_value=0,
        max_value=500,
        required=False,
        allow_null=True,
    )
    active = serializers.BooleanField(required=False)
    confirm = serializers.BooleanField(required=False, default=False)
    barangays = serializers.ListField(
        child=serializers.CharField(max_length=120), required=False
    )

    def validate_radius_km(self, value):
        """AD1: within the admin's bounds (settings)."""
        from decimal import Decimal

        from settings_store.cache import get_setting

        low = Decimal(str(get_setting("area_radius_min_km")))
        high = Decimal(str(get_setting("area_radius_max_km")))
        if not low <= value <= high:
            raise serializers.ValidationError(f"Between {low} and {high} km.")
        return value


class AreaErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()
    shops = serializers.ListField(child=serializers.DictField(), required=False)


def refused(error: AreaError) -> Response:
    code = status.HTTP_400_BAD_REQUEST if error.code == "areas_overlap" else 409
    if error.code == "area_in_use":
        code = 409
    return Response(
        {"code": error.code, "detail": str(error), "shops": error.shops}, status=code
    )


def set_barangays(area: Area, names: list[str]) -> None:
    wanted = {name.strip() for name in names if name.strip()}
    Barangay.objects.filter(area=area).exclude(name__in=wanted).update(area=None)
    for name in wanted:
        barangay, _ = Barangay.objects.get_or_create(
            name=name,
            defaults={"center_lat": area.center.y, "center_lng": area.center.x},
        )
        if barangay.area_id != area.pk:
            barangay.area = area
            barangay.save(update_fields=["area"])


class AdminAreaListView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminListAreas", responses={200: AdminAreaSerializer(many=True)}
    )
    def get(self, request):
        return Response(AdminAreaSerializer(Area.objects.all(), many=True).data)

    @extend_schema(
        operation_id="adminCreateArea",
        request=AreaInputSerializer,
        responses={201: AdminAreaSerializer, 400: AreaErrorSerializer},
    )
    def post(self, request):
        body = AreaInputSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        try:
            area = create_area(
                name=data["name"],
                province=data["province"],
                lat=data["lat"],
                lng=data["lng"],
                radius_km=data["radius_km"],
                by=request.user,
                **{key: data[key] for key in FEES if key in data},
            )
        except AreaError as error:
            return refused(error)
        if "barangays" in data:
            set_barangays(area, data["barangays"])
        return Response(AdminAreaSerializer(area).data, status=status.HTTP_201_CREATED)


class _AdminAreaDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminUpdateArea",
        request=AreaInputSerializer(partial=True),
        responses={
            200: AdminAreaSerializer,
            400: AreaErrorSerializer,
            409: OpenApiResponse(response=AreaErrorSerializer),
        },
    )
    def patch(self, request, id: int):
        area = get_object_or_404(Area, pk=id)
        body = AreaInputSerializer(data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        data = dict(body.validated_data)
        confirm = data.pop("confirm", False)
        names = data.pop("barangays", None)
        try:
            area = update_area(area, data, by=request.user, confirm=confirm)
        except AreaError as error:
            return refused(error)
        if names is not None:
            set_barangays(area, names)
        return Response(AdminAreaSerializer(area).data)


class PreviewSerializer(serializers.Serializer):
    shops_outside = serializers.IntegerField()
    shops = serializers.ListField(child=serializers.DictField())
    riders = serializers.IntegerField()


class DeleteAreaSerializer(serializers.Serializer):
    confirm = serializers.CharField()

    def validate_confirm(self, value):
        if value != "DELETE":
            raise serializers.ValidationError('Type "DELETE" to confirm.')
        return value


class AdminAreaPreviewView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminPreviewArea",
        parameters=[
            OpenApiParameter("lat", float, required=True),
            OpenApiParameter("lng", float, required=True),
            OpenApiParameter("radius_km", float, required=True),
        ],
        responses={200: PreviewSerializer},
    )
    def get(self, request, id: int):
        area = get_object_or_404(Area, pk=id)
        try:
            lat = float(request.query_params["lat"])
            lng = float(request.query_params["lng"])
            radius = float(request.query_params["radius_km"])
        except KeyError, ValueError:
            return Response(
                {"detail": "lat, lng and radius_km are needed."}, status=400
            )
        return Response(preview(area, lat, lng, radius))


class AdminAreaDeleteMixin:
    @extend_schema(
        operation_id="adminDeleteArea",
        parameters=[OpenApiParameter("confirm", str, required=True)],
        request=None,
        responses={204: None, 409: AreaErrorSerializer},
    )
    def delete(self, request, id: int):
        area = get_object_or_404(Area, pk=id)
        # Type-to-confirm: "DELETE", as ?confirm= (browsers) or in the body.
        word = request.query_params.get("confirm") or request.data.get("confirm", "")
        DeleteAreaSerializer(data={"confirm": word}).is_valid(raise_exception=True)
        try:
            delete_area(area, by=request.user)
        except AreaError as error:
            return refused(error)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminAreaDetailView(AdminAreaDeleteMixin, _AdminAreaDetailView):
    """PATCH to change, DELETE an unused area (AD1)."""
