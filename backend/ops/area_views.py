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
    # UI15-8: the PSGC province and cities/municipalities it covers.
    province_code = serializers.CharField(
        source="province_place_id", allow_null=True, read_only=True
    )
    city_codes = serializers.SerializerMethodField()
    cities = serializers.SerializerMethodField()
    # UI16-2: the Areas list groups by region, then province.
    region_code = serializers.SerializerMethodField()
    region_name = serializers.SerializerMethodField()

    class Meta:
        model = Area
        fields = [
            "id",
            "name",
            "province",
            "province_code",
            "city_codes",
            "cities",
            "region_code",
            "region_name",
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

    def get_region_code(self, area) -> str | None:
        return area.province_place.region_id if area.province_place else None

    def get_region_name(self, area) -> str | None:
        return area.province_place.region.name if area.province_place else None

    def get_city_codes(self, area) -> list[str]:
        return list(area.cities.values_list("code", flat=True))

    def get_cities(self, area) -> list[str]:
        return list(area.cities.values_list("name", flat=True))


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
    # UI15-8: the PSGC province and the cities/municipalities covered.
    province_code = serializers.CharField(max_length=9, required=False)
    city_codes = serializers.ListField(
        child=serializers.CharField(max_length=9), required=False, max_length=200
    )

    def validate(self, attrs):
        from places.models import City, Province

        code = attrs.get("province_code")
        if code is not None:
            province = Province.objects.filter(pk=code, active=True).first()
            if province is None:
                raise serializers.ValidationError(
                    {"province_code": "Choose a province from the list."}
                )
            attrs["province_place"] = province
            attrs["province"] = province.name
        cities = attrs.get("city_codes")
        if cities is not None:
            found = City.objects.filter(pk__in=cities, active=True)
            if code is not None:
                found = found.filter(province_id=code)
            if found.count() != len(set(cities)):
                raise serializers.ValidationError(
                    {"city_codes": "Choose cities in the area's province."}
                )
            attrs["cities"] = list(found)
        return attrs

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


def _pop_places(data: dict) -> dict:
    data.pop("province_code", None)
    data.pop("city_codes", None)
    out = {}
    if "province_place" in data:
        out["province_place"] = data.pop("province_place")
    if "cities" in data:
        out["cities"] = data.pop("cities")
    return out


def _save_places(area: Area, places: dict) -> None:
    if "province_place" in places:
        area.province_place = places["province_place"]
        area.province = places["province_place"].name
        area.save(update_fields=["province_place", "province"])
    if "cities" in places:
        area.cities.set(places["cities"])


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
        _save_places(area, _pop_places(dict(data)))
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
        places = _pop_places(data)
        try:
            area = (
                update_area(area, data, by=request.user, confirm=confirm)
                if data
                else area
            )
        except AreaError as error:
            return refused(error)
        if names is not None:
            set_barangays(area, names)
        _save_places(area, places)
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


# UI15-8: each area's figures for the Areas page.
class AreaStatsSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    shops = serializers.IntegerField()
    shops_open_today = serializers.IntegerField()
    riders = serializers.IntegerField()
    riders_online = serializers.IntegerField()
    barangays = serializers.IntegerField()
    customers = serializers.IntegerField()
    orders_week = serializers.IntegerField()
    orders_7d = serializers.ListField(child=serializers.IntegerField())


def area_stats(area: Area) -> dict:
    from datetime import timedelta

    from django.utils import timezone

    from catalog.hours import local_now
    from catalog.models import DailyCheckIn, Shop
    from orders.models import Order
    from places.models import Barangay as Place
    from riders.models import Rider

    now = local_now()
    today = now.date()
    shops = Shop.objects.filter(area=area).exclude(status=Shop.Status.DISABLED)
    live = shops.filter(status=Shop.Status.APPROVED)
    closed = set(
        DailyCheckIn.objects.filter(
            shop__in=live, date=today, answer="closed"
        ).values_list("shop_id", flat=True)
    )
    riders = Rider.objects.filter(area=area, status=Rider.Status.APPROVED)
    cities = list(area.cities.values_list("code", flat=True))
    barangays = (
        Place.objects.filter(city_id__in=cities, active=True).count()
        if cities
        else area.barangays.count()
    )
    orders = Order.objects.filter(shop__area=area)
    customers = (
        orders.filter(created_at__gte=now - timedelta(days=90))
        .values("customer_id")
        .distinct()
        .count()
    )
    first = today - timedelta(days=6)
    counts = {d: 0 for d in (first + timedelta(days=i) for i in range(7))}
    for created in orders.filter(created_at__date__gte=first).values_list(
        "created_at", flat=True
    ):
        day = timezone.localtime(created).date()
        if day in counts:
            counts[day] += 1
    return {
        "id": area.pk,
        "name": area.name,
        "shops": shops.count(),
        "shops_open_today": live.exclude(pk__in=closed).count(),
        "riders": riders.count(),
        "riders_online": riders.filter(online=True).count(),
        "barangays": barangays,
        "customers": customers,
        "orders_week": sum(counts.values()),
        "orders_7d": list(counts.values()),
    }


class AreaStatsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminAreaStats", responses={200: AreaStatsSerializer(many=True)}
    )
    def get(self, request):
        return Response(
            AreaStatsSerializer(
                [area_stats(a) for a in Area.objects.order_by("name")], many=True
            ).data
        )


# UI16-3: shops at their pins (photo or icon, open state) and riders online,
# for the Service areas map.
class ShopPinSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    lat = serializers.FloatField()
    lng = serializers.FloatField()
    photo = serializers.CharField(allow_null=True)
    state = serializers.ChoiceField(choices=["open", "closed", "silent"])
    area_id = serializers.IntegerField()


class RiderPinSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    lat = serializers.FloatField()
    lng = serializers.FloatField()


class PinsSerializer(serializers.Serializer):
    shops = ShopPinSerializer(many=True)
    riders = RiderPinSerializer(many=True)


class AreaPinsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminAreaPins",
        parameters=[OpenApiParameter("area", int, required=False)],
        responses={200: PinsSerializer},
    )
    def get(self, request):
        from catalog.hours import checkin_on, is_open, local_now
        from catalog.models import Shop
        from riders.models import Rider

        shops = Shop.objects.exclude(status=Shop.Status.DISABLED).prefetch_related(
            "hours"
        )
        riders = Rider.objects.filter(
            status=Rider.Status.APPROVED, online=True, location__isnull=False
        )
        area = request.query_params.get("area")
        if area and area.isdigit():
            shops = shops.filter(area_id=int(area))
            riders = riders.filter(area_id=int(area))
        today = local_now().date()
        pins = []
        for shop in shops[:1000]:
            if checkin_on(shop, today) is None:
                state = "silent"
            else:
                state = "open" if is_open(shop) else "closed"
            pins.append(
                {
                    "id": shop.pk,
                    "name": shop.name,
                    "lat": shop.location.y,
                    "lng": shop.location.x,
                    "photo": shop.photo_link or None,
                    "state": state,
                    "area_id": shop.area_id,
                }
            )
        dots = [
            {
                "id": r.pk,
                "name": r.name or "Rider",
                "lat": r.location.y,
                "lng": r.location.x,
            }
            for r in riders[:500]
        ]
        return Response(PinsSerializer({"shops": pins, "riders": dots}).data)
