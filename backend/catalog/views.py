"""Public browse endpoints (S1-09.1). No account is needed to browse."""

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Area, Category
from .serializers import (
    AreaQuerySerializer,
    AreaSerializer,
    AreaShopsSerializer,
    CategorySerializer,
)
from .services import list_area_shops


class AreaListView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(operation_id="listAreas", responses={200: AreaSerializer(many=True)})
    def get(self, request):
        areas = Area.objects.filter(active=True)
        return Response(AreaSerializer(areas, many=True).data)


class CategoryListView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="listCategories", responses={200: CategorySerializer(many=True)}
    )
    def get(self, request):
        return Response(CategorySerializer(Category.objects.all(), many=True).data)


class ShopListView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="listAreaShops",
        parameters=[
            OpenApiParameter("area", int, required=True, description="Area id")
        ],
        responses={
            200: AreaShopsSerializer,
            400: OpenApiResponse(description="No area given"),
            404: OpenApiResponse(description="No such area"),
        },
    )
    def get(self, request):
        query = AreaQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        area = get_object_or_404(Area, pk=query.validated_data["area"], active=True)
        body = {"area": area, "shops": list_area_shops(area)}
        return Response(AreaShopsSerializer(body).data)
