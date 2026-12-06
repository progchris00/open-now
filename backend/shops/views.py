"""The merchant's own shop (S2-03.1): read it, sign it up, add the ID photo.

Signing up is open to a signed-in customer (who becomes the merchant);
everything else is for the merchant only and reaches only their own shop.
"""

from django.http import Http404
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Account
from accounts.permissions import IsMerchant, account_of
from catalog.models import Shop
from catalog.photos import PhotoError, remove_shop_photo, set_shop_photo
from catalog.serializers import PhotoErrorSerializer, PhotoUploadSerializer
from catalog.services import merchant_shop, require_role

from .serializers import (
    DiscountPercentSerializer,
    IdPhotoSerializer,
    MerchantShopSerializer,
    ShopErrorSerializer,
    ShopSignUpSerializer,
)
from .services import (
    DiscountError,
    SignUpError,
    save_id_photo,
    set_senior_pwd_percent,
    sign_up,
)

ERROR = OpenApiResponse(response=ShopErrorSerializer)
STATUS_FOR = {
    "already_has_shop": status.HTTP_409_CONFLICT,
    "invalid_photo": status.HTTP_400_BAD_REQUEST,
    "photo_too_large": status.HTTP_400_BAD_REQUEST,
    "outside_service_area": status.HTTP_400_BAD_REQUEST,
}


class CanRunAShop(BasePermission):
    """Merchants, and customers signing up to become one."""

    def has_permission(self, request, view) -> bool:
        account = account_of(request.user)
        if account is None or account.status != Account.Status.ACTIVE:
            return False
        if request.method == "POST":
            return account.role in (Account.Role.CUSTOMER, Account.Role.MERCHANT)
        from catalog.models import ShopMember

        return (
            account.role == Account.Role.MERCHANT
            or ShopMember.objects.filter(user=request.user, active=True).exists()
        )


def refused(error: SignUpError) -> Response:
    return Response(
        {"code": error.code, "detail": str(error)}, status=STATUS_FOR[error.code]
    )


def own_shop_or_404(user) -> Shop:
    shop = merchant_shop(user)
    if shop is None:
        raise Http404("You do not have a shop yet.")
    return shop


class MerchantShopView(APIView):
    permission_classes = [CanRunAShop]

    @extend_schema(
        operation_id="getMerchantShop",
        responses={
            200: MerchantShopSerializer,
            404: OpenApiResponse(description="No shop yet"),
        },
    )
    def get(self, request):
        return Response(MerchantShopSerializer(own_shop_or_404(request.user)).data)

    @extend_schema(
        operation_id="signUpShop",
        request=ShopSignUpSerializer,
        responses={201: MerchantShopSerializer, 400: ERROR, 409: ERROR},
    )
    def post(self, request):
        body = ShopSignUpSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            shop = sign_up(account_of(request.user), body.details())
        except SignUpError as error:
            return refused(error)
        return Response(
            MerchantShopSerializer(shop).data, status=status.HTTP_201_CREATED
        )


class IdPhotoView(APIView):
    permission_classes = [IsMerchant]
    parser_classes = [MultiPartParser]

    @extend_schema(
        operation_id="uploadShopIdPhoto",
        request={"multipart/form-data": IdPhotoSerializer},
        responses={200: MerchantShopSerializer, 400: ERROR, 404: OpenApiResponse()},
    )
    def post(self, request):
        require_role(request.user, "owner")
        shop = own_shop_or_404(request.user)
        body = IdPhotoSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            shop = save_id_photo(shop, body.validated_data["photo"])
        except SignUpError as error:
            return refused(error)
        return Response(MerchantShopSerializer(shop).data)


class ShopPhotoView(APIView):
    """Add, replace or remove the shop's cover photo (M3); public, unlike the
    ID photo."""

    permission_classes = [IsMerchant]
    parser_classes = [MultiPartParser]

    @extend_schema(
        operation_id="uploadShopPhoto",
        request={"multipart/form-data": PhotoUploadSerializer},
        responses={
            200: MerchantShopSerializer,
            400: OpenApiResponse(response=PhotoErrorSerializer),
            404: OpenApiResponse(),
        },
    )
    def post(self, request):
        require_role(request.user, "owner")
        shop = own_shop_or_404(request.user)
        body = PhotoUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            shop = set_shop_photo(shop, body.validated_data["photo"], by=request.user)
        except PhotoError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(MerchantShopSerializer(shop).data)

    @extend_schema(
        operation_id="removeShopPhoto",
        request=None,
        responses={200: MerchantShopSerializer, 404: OpenApiResponse()},
    )
    def delete(self, request):
        require_role(request.user, "owner")
        shop = remove_shop_photo(own_shop_or_404(request.user), by=request.user)
        return Response(MerchantShopSerializer(shop).data)


class ShopDiscountView(APIView):
    """M4: the shop's own Senior/PWD discount percent, never below the floor."""

    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="setShopDiscountPercent",
        request=DiscountPercentSerializer,
        responses={200: MerchantShopSerializer, 400: OpenApiResponse()},
    )
    def patch(self, request):
        require_role(request.user, "owner")
        shop = own_shop_or_404(request.user)
        body = DiscountPercentSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            shop = set_senior_pwd_percent(
                shop, body.validated_data["senior_pwd_percent"], by=request.user
            )
        except DiscountError as error:
            return Response(
                {"senior_pwd_percent": [str(error)]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(MerchantShopSerializer(shop).data)
