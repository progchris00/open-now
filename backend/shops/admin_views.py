"""Admin: approve, pause or disable shops (S3-19.1).

The ID photo is private: only admins can open it, through this API, and
every view is audited.
"""

from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.models import Shop
from core.private_files import private_file

from .services import (
    ADMIN_STATUSES,
    ApprovalError,
    approve_shop,
    record_id_photo_view,
    set_shop_status,
)


class AdminShopSerializer(serializers.ModelSerializer):
    category = serializers.CharField(source="category.slug")
    area_name = serializers.CharField(source="area.name")
    owner_mobile = serializers.CharField(source="owner.account.mobile")
    has_id_photo = serializers.SerializerMethodField()

    class Meta:
        model = Shop
        fields = [
            "id",
            "name",
            "category",
            "area",
            "area_name",
            "barangay",
            "street",
            "landmark",
            "status",
            "uses_own_rider",
            "owner_mobile",
            "has_id_photo",
            "pending_name",
            "created_at",
        ]

    def get_has_id_photo(self, shop) -> bool:
        return bool(shop.id_photo)


class ShopStatusSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[(s, s) for s in ADMIN_STATUSES])
    reason = serializers.CharField(max_length=300)


def admin_shops():
    return Shop.objects.select_related("area", "category", "owner__account")


class AdminShopListView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminListShops",
        parameters=[OpenApiParameter("status", str, required=False)],
        responses={200: AdminShopSerializer(many=True)},
    )
    def get(self, request):
        shops = admin_shops()
        wanted = request.query_params.get("status")
        if wanted:
            shops = shops.filter(status=wanted)
        # Waiting shops first, oldest first, so none waits past the target.
        shops = sorted(
            shops[:500], key=lambda s: (s.status != Shop.Status.PENDING, s.created_at)
        )
        return Response(AdminShopSerializer(shops, many=True).data)


class AdminShopIdPhotoView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminShopIdPhoto",
        responses={
            (200, "image/*"): OpenApiResponse(description="The ID photo"),
            404: OpenApiResponse(description="No such shop or no photo yet"),
        },
    )
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        if not shop.id_photo:
            raise Http404("No ID photo yet.")
        record_id_photo_view(shop, by=request.user)
        return private_file(shop.id_photo)


class AdminApproveShopView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminApproveShop",
        request=None,
        responses={
            200: AdminShopSerializer,
            409: OpenApiResponse(description="Required profile items missing"),
        },
    )
    def post(self, request, id: int):
        shop = get_object_or_404(admin_shops(), pk=id)
        try:
            approve_shop(shop, by=request.user)
        except ApprovalError as error:
            return Response(
                {
                    "code": "profile_incomplete",
                    "detail": str(error),
                    "missing": getattr(error, "missing", []),
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(AdminShopSerializer(shop).data)


class AdminShopStatusView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSetShopStatus",
        request=ShopStatusSerializer,
        responses={200: AdminShopSerializer},
    )
    def post(self, request, id: int):
        shop = get_object_or_404(admin_shops(), pk=id)
        body = ShopStatusSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        set_shop_status(
            shop,
            body.validated_data["status"],
            body.validated_data["reason"],
            by=request.user,
        )
        return Response(AdminShopSerializer(shop).data)
