"""Catalog endpoints.

Public browsing (S1-09.1, and the shop page from S2-04.1) needs no account.
The merchant routes (S2-04.1) only ever reach the signed-in merchant's own
shop; another shop's product answers 404, the same as a missing one.
"""

from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsMerchant

from .models import Area, Category, Product, Shop
from .photos import PhotoError, remove_product_photo, set_product_photo
from .search import search
from .serializers import (
    AreaQuerySerializer,
    AreaSerializer,
    AreaShopsSerializer,
    BarangaySerializer,
    CategorySerializer,
    PhotoErrorSerializer,
    PhotoUploadSerializer,
    ProductSerializer,
    SearchQuerySerializer,
    SearchResultsSerializer,
    ShopDetailSerializer,
)
from .services import (
    delete_product,
    list_area_shops,
    merchant_shop,
    require_role,
    save_product,
    shop_page,
)

NOT_YOURS = OpenApiResponse(description="No such product in your shop")


class AreaListView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(operation_id="listAreas", responses={200: AreaSerializer(many=True)})
    def get(self, request):
        areas = Area.objects.filter(active=True)
        return Response(AreaSerializer(areas, many=True).data)


class AreaLocateView(APIView):
    """A3: the area containing a point (the customer's phone location)."""

    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="locateArea",
        parameters=[
            OpenApiParameter("lat", float, required=True),
            OpenApiParameter("lng", float, required=True),
        ],
        responses={200: AreaSerializer, 404: OpenApiResponse(description="Not served")},
    )
    def get(self, request):
        from .areas import area_for_point

        try:
            lat = float(request.query_params["lat"])
            lng = float(request.query_params["lng"])
        except KeyError, ValueError:
            return Response(
                {"detail": "Give lat and lng."}, status=status.HTTP_400_BAD_REQUEST
            )
        if not (-90 <= lat <= 90 and -180 <= lng <= 180):
            return Response(
                {"detail": "Give lat and lng."}, status=status.HTTP_400_BAD_REQUEST
            )
        area = area_for_point(lat, lng)
        if area is None:
            raise Http404("Openow doesn't deliver there yet.")
        return Response(AreaSerializer(area).data)


class AreaBarangaysView(APIView):
    """A3: the barangays inside an area, for the checkout select."""

    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="listAreaBarangays", responses={200: BarangaySerializer(many=True)}
    )
    def get(self, request, id: int):
        area = get_object_or_404(Area, pk=id, active=True)
        return Response(
            BarangaySerializer(area.barangays.order_by("name"), many=True).data
        )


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
            OpenApiParameter("area", int, required=True, description="Area id"),
            OpenApiParameter(
                "for_me", int, required=False, description="1: mark recommended shops"
            ),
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
        shops = list_area_shops(area)
        if request.query_params.get("for_me") == "1":
            from .recommend import mark_recommended

            shops = mark_recommended(request.user, shops)
        body = {"area": area, "shops": shops}
        return Response(AreaShopsSerializer(body).data)


class ShopDetailView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="getShop",
        responses={
            200: ShopDetailSerializer,
            404: OpenApiResponse(description="No such shop"),
        },
    )
    def get(self, request, id: int):
        shop = get_object_or_404(
            Shop.objects.select_related("area", "category").prefetch_related("hours"),
            pk=id,
            status=Shop.Status.APPROVED,
            area__active=True,
        )
        return Response(ShopDetailSerializer(shop_page(shop)).data)


def own_shop_or_404(user) -> Shop:
    shop = merchant_shop(user)
    if shop is None:
        raise Http404("You do not have a shop yet.")
    return shop


class MerchantProductListView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="listMerchantProducts",
        responses={200: ProductSerializer(many=True)},
    )
    def get(self, request):
        shop = own_shop_or_404(request.user)
        products = shop.products.filter(archived=False).prefetch_related("options")
        return Response(ProductSerializer(products, many=True).data)

    @extend_schema(
        operation_id="createMerchantProduct",
        request=ProductSerializer,
        responses={201: ProductSerializer},
    )
    def post(self, request):
        require_role(request.user, "manager")
        shop = own_shop_or_404(request.user)
        body = ProductSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        values = dict(body.validated_data)
        options = values.pop("options", [])
        product = save_product(shop, values, options)
        return Response(ProductSerializer(product).data, status=status.HTTP_201_CREATED)


class MerchantProductDetailView(APIView):
    permission_classes = [IsMerchant]

    def product(self, request, id: int) -> Product:
        shop = own_shop_or_404(request.user)
        return get_object_or_404(shop.products.filter(archived=False), pk=id)

    @extend_schema(
        operation_id="updateMerchantProduct",
        request=ProductSerializer,
        responses={200: ProductSerializer, 404: NOT_YOURS},
    )
    def patch(self, request, id: int):
        if set(request.data) - {"available"}:
            require_role(request.user, "manager")
        product = self.product(request, id)
        body = ProductSerializer(product, data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        values = dict(body.validated_data)
        options = values.pop("options", None)
        product = save_product(product.shop, values, options, product=product)
        return Response(ProductSerializer(product).data)

    @extend_schema(
        operation_id="deleteMerchantProduct",
        responses={204: None, 404: NOT_YOURS},
    )
    def delete(self, request, id: int):
        require_role(request.user, "manager")
        delete_product(self.product(request, id))
        return Response(status=status.HTTP_204_NO_CONTENT)


class SearchView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        operation_id="search",
        parameters=[SearchQuerySerializer],
        responses={
            200: SearchResultsSerializer,
            400: OpenApiResponse(description="No area given"),
            404: OpenApiResponse(description="No such area"),
        },
    )
    def get(self, request):
        query = SearchQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        data = query.validated_data
        area = get_object_or_404(Area, pk=data["area"], active=True)
        results = search(area, q=data["q"], category=data["category"])
        return Response(SearchResultsSerializer(results).data)


PHOTO_REFUSED = OpenApiResponse(response=PhotoErrorSerializer)


def photo_refused(error: PhotoError) -> Response:
    return Response(
        {"code": error.code, "detail": str(error)}, status=status.HTTP_400_BAD_REQUEST
    )


class MerchantProductPhotoView(APIView):
    """Add, replace or remove a product's photo (M3)."""

    permission_classes = [IsMerchant]
    parser_classes = [MultiPartParser]

    def product(self, request, id: int) -> Product:
        shop = own_shop_or_404(request.user)
        return get_object_or_404(shop.products.filter(archived=False), pk=id)

    @extend_schema(
        operation_id="uploadProductPhoto",
        request={"multipart/form-data": PhotoUploadSerializer},
        responses={200: ProductSerializer, 400: PHOTO_REFUSED, 404: NOT_YOURS},
    )
    def post(self, request, id: int):
        require_role(request.user, "manager")
        product = self.product(request, id)
        body = PhotoUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            product = set_product_photo(
                product, body.validated_data["photo"], by=request.user
            )
        except PhotoError as error:
            return photo_refused(error)
        return Response(ProductSerializer(product).data)

    @extend_schema(
        operation_id="removeProductPhoto",
        request=None,
        responses={200: ProductSerializer, 404: NOT_YOURS},
    )
    def delete(self, request, id: int):
        require_role(request.user, "manager")
        product = remove_product_photo(self.product(request, id), by=request.user)
        return Response(ProductSerializer(product).data)
