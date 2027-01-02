"""UI21-1: areas grouped by PH region. The Areas page shows the busiest three,
a page lists every region, and each region lists all its areas. Areas
without a PSGC province go under "No region yet" (code "none")."""

from __future__ import annotations

from django.db.models import Count
from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.models import Area
from places.models import Region

NONE = "none"
PREVIEW = 5


def status_of(area: Area) -> str:
    if not area.active:
        return "off"
    return "paused" if area.paused else "active"


def areas():
    return (
        Area.objects.select_related("province_place")
        .annotate(
            shop_count=Count("shops", distinct=True),
            rider_count=Count("riders", distinct=True),
        )
        .order_by("name")
    )


def region_code(area: Area) -> str:
    return area.province_place.region_id if area.province_place else NONE


class RegionAreaSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    province = serializers.CharField()
    status = serializers.ChoiceField(choices=["active", "paused", "off"])
    shops = serializers.IntegerField()
    riders = serializers.IntegerField()
    cities = serializers.IntegerField()


class RegionSummarySerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()
    area_count = serializers.IntegerField()
    active = serializers.IntegerField()
    paused = serializers.IntegerField()
    shops = serializers.IntegerField()
    provinces = serializers.ListField(child=serializers.CharField())
    preview = RegionAreaSerializer(many=True)


class RegionDetailSerializer(serializers.Serializer):
    code = serializers.CharField()
    name = serializers.CharField()
    areas = RegionAreaSerializer(many=True)


def row(area: Area, cities: dict[int, int]) -> dict:
    return {
        "id": area.pk,
        "name": area.name,
        "province": area.province_place.name if area.province_place else area.province,
        "status": status_of(area),
        "shops": area.shop_count,
        "riders": area.rider_count,
        "cities": cities.get(area.pk, 0),
    }


def city_counts(ids) -> dict[int, int]:
    through = Area.cities.through
    return {
        r["area_id"]: r["n"]
        for r in through.objects.filter(area_id__in=ids)
        .values("area_id")
        .annotate(n=Count("city_id"))
    }


def summary(code: str, name: str, items: list[Area], cities) -> dict:
    return {
        "code": code,
        "name": name,
        "area_count": len(items),
        "active": sum(1 for a in items if status_of(a) == "active"),
        "paused": sum(1 for a in items if status_of(a) == "paused"),
        "shops": sum(a.shop_count for a in items),
        "provinces": sorted({row(a, cities)["province"] for a in items}),
        "preview": [row(a, cities) for a in items[:PREVIEW]],
    }


class AreaRegionsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminAreaRegions",
        responses={200: RegionSummarySerializer(many=True)},
    )
    def get(self, request):
        listed = list(areas())
        cities = city_counts([a.pk for a in listed])
        grouped: dict[str, list[Area]] = {}
        for a in listed:
            grouped.setdefault(region_code(a), []).append(a)
        rows = [
            summary(r.code, r.name, grouped.get(r.code, []), cities)
            for r in Region.objects.all()
        ]
        # Busiest first, then by name; empty regions end up last.
        rows.sort(key=lambda r: (-r["area_count"], r["name"]))
        if grouped.get(NONE):
            rows.append(summary(NONE, "No region yet", grouped[NONE], cities))
        return Response(RegionSummarySerializer(rows, many=True).data)


class AreaRegionView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminAreaRegion", responses={200: RegionDetailSerializer}
    )
    def get(self, request, code: str):
        if code == NONE:
            name = "No region yet"
            items = list(areas().filter(province_place__isnull=True))
        else:
            region = Region.objects.filter(pk=code).first()
            if region is None:
                raise Http404
            name = region.name
            items = list(areas().filter(province_place__region_id=code))
        cities = city_counts([a.pk for a in items])
        return Response(
            RegionDetailSerializer(
                {"code": code, "name": name, "areas": [row(a, cities) for a in items]}
            ).data
        )
