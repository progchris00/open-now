"""UI15-2: Philippine places for every address picker (public, read-only).

Province → City/Municipality → Barangay, plus a type-ahead search. The list
only changes with a PSGC refresh, so responses are cached for a day.
"""

from __future__ import annotations

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import cache_page
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Barangay, City, Province
from .serializers import CitySerializer, PlaceHitSerializer, PlaceSerializer

DAY = 60 * 60 * 24


def _code(request, name: str) -> str:
    code = (request.query_params.get(name) or "").strip()
    if not (code.isdigit() and len(code) == 9):
        raise ValidationError({name: "A 9-digit PSGC code."})
    return code


@method_decorator(cache_page(DAY), name="get")
class ProvinceListView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(operation_id="placesProvinces", responses=PlaceSerializer(many=True))
    def get(self, request):
        rows = (
            Province.objects.filter(active=True).order_by("name").values("code", "name")
        )
        return Response(list(rows))


@method_decorator(cache_page(DAY), name="get")
class CityListView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="placesCities",
        parameters=[OpenApiParameter("province", str, required=True)],
        responses=CitySerializer(many=True),
    )
    def get(self, request):
        code = _code(request, "province")
        rows = (
            City.objects.filter(province_id=code, active=True)
            .order_by("name")
            .values("code", "name", "kind")
        )
        return Response(list(rows))


@method_decorator(cache_page(DAY), name="get")
class BarangayListView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="placesBarangays",
        parameters=[OpenApiParameter("city", str, required=True)],
        responses=PlaceSerializer(many=True),
    )
    def get(self, request):
        code = _code(request, "city")
        rows = (
            Barangay.objects.filter(city_id=code, active=True)
            .order_by("name")
            .values("code", "name")
        )
        return Response(list(rows))


def hit(b: Barangay) -> dict:
    return {
        "code": b.code,
        "barangay": b.name,
        "city": b.city.name,
        "city_code": b.city_id,
        "province": b.city.province.name,
        "province_code": b.city.province_id,
        "label": f"{b.name}, {b.city.name}, {b.city.province.name}",
    }


class PlaceSearchView(APIView):
    """Type-ahead: 'andagao kal' → 'Andagao, Kalibo, Aklan' (up to 20)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="placesSearch",
        parameters=[
            OpenApiParameter("q", str, required=True),
            OpenApiParameter("province", str, required=False),
        ],
        responses=PlaceHitSerializer(many=True),
    )
    def get(self, request):
        words = (request.query_params.get("q") or "").strip().split()[:4]
        if not words or len(" ".join(words)) < 2:
            raise ValidationError({"q": "Type at least 2 letters."})
        rows = Barangay.objects.filter(active=True).select_related("city__province")
        first, rest = words[0], words[1:]
        rows = rows.filter(name__icontains=first)
        for word in rest:
            rows = rows.filter(
                Q(name__icontains=word)
                | Q(city__name__icontains=word)
                | Q(city__province__name__icontains=word)
            )
        province = request.query_params.get("province")
        if province:
            rows = rows.filter(city__province_id=province)
        return Response([hit(b) for b in rows.order_by("name")[:20]])


@method_decorator(cache_page(DAY), name="get")
class BarangayDetailView(APIView):
    """One barangay with its city and province (to fill a picker from a code)."""

    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(operation_id="placesBarangay", responses=PlaceHitSerializer)
    def get(self, request, code: str):
        return Response(
            hit(
                get_object_or_404(
                    Barangay.objects.select_related("city__province"), pk=code
                )
            )
        )
