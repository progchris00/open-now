"""M6: the shop profile, its progress and its documents."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsMerchant
from audit.log import record
from catalog.models import Shop, ShopDocument
from catalog.services import merchant_shop, require_role
from core.private_files import private_file
from places.fields import PlaceField

from .documents import (
    DocumentError,
    ProfileError,
    decide_name,
    progress,
    review_document,
    update_profile,
    upload_document,
)
from .serializers import MerchantShopSerializer
from .views import own_shop_or_404


class ProgressItemSerializer(serializers.Serializer):
    key = serializers.CharField()
    label = serializers.CharField()
    done = serializers.BooleanField()
    required = serializers.BooleanField()
    link = serializers.CharField()


class ProgressSerializer(serializers.Serializer):
    percent = serializers.IntegerField()
    done = serializers.IntegerField()
    total = serializers.IntegerField()
    items = ProgressItemSerializer(many=True)


class ProfileSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120, required=False)
    description = serializers.CharField(
        max_length=500, required=False, allow_blank=True
    )
    barangay = serializers.CharField(max_length=120, required=False)
    # UI15-3: the PSGC barangay; it fills the barangay text.
    place = PlaceField()
    street = serializers.CharField(max_length=200, required=False, allow_blank=True)
    landmark = serializers.CharField(max_length=200, required=False, allow_blank=True)
    has_storefront = serializers.BooleanField(required=False)
    latitude = serializers.FloatField(required=False, min_value=-90, max_value=90)
    longitude = serializers.FloatField(required=False, min_value=-180, max_value=180)


class DocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShopDocument
        fields = ["id", "kind", "status", "reason", "expires_on", "created_at"]


class DocumentUploadSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=ShopDocument.Kind.choices)
    file = serializers.FileField()
    expires_on = serializers.DateField(required=False, allow_null=True)


class ReviewSerializer(serializers.Serializer):
    approve = serializers.BooleanField()
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True)


class DecideNameSerializer(serializers.Serializer):
    approve = serializers.BooleanField()


class CodeErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()


class ProfileProgressView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getShopProgress", responses={200: ProgressSerializer})
    def get(self, request):
        items = progress(own_shop_or_404(request.user))
        done = sum(1 for item in items if item["done"])
        return Response(
            {
                "percent": round(100 * done / len(items)),
                "done": done,
                "total": len(items),
                "items": items,
            }
        )


class ProfileView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="updateShopProfile",
        request=ProfileSerializer,
        responses={200: MerchantShopSerializer},
    )
    def patch(self, request):
        require_role(request.user, "owner")
        shop = own_shop_or_404(request.user)
        body = ProfileSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            shop = update_profile(shop, body.validated_data, by=request.user)
        except ProfileError as error:
            return Response(
                {"field": error.field, "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(MerchantShopSerializer(shop).data)


class MerchantDocumentsView(APIView):
    permission_classes = [IsMerchant]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(
        operation_id="listShopDocuments", responses={200: DocumentSerializer(many=True)}
    )
    def get(self, request):
        require_role(request.user, "owner")
        shop = own_shop_or_404(request.user)
        return Response(DocumentSerializer(shop.documents.all(), many=True).data)

    @extend_schema(
        operation_id="uploadShopDocument",
        request={"multipart/form-data": DocumentUploadSerializer},
        responses={201: DocumentSerializer, 400: CodeErrorSerializer},
    )
    def post(self, request):
        require_role(request.user, "owner")
        shop = own_shop_or_404(request.user)
        body = DocumentUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            doc = upload_document(
                shop,
                kind=body.validated_data["kind"],
                upload=body.validated_data["file"],
                expires_on=body.validated_data.get("expires_on"),
                by=request.user,
            )
        except DocumentError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(DocumentSerializer(doc).data, status=status.HTTP_201_CREATED)


class MerchantDocumentFileView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getShopDocumentFile", responses={200: bytes})
    def get(self, request, id: int):
        require_role(request.user, "owner")
        doc = get_object_or_404(ShopDocument, pk=id, shop=merchant_shop(request.user))
        return private_file(doc.file)


class AdminShopDocumentsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminListShopDocuments",
        responses={200: DocumentSerializer(many=True)},
    )
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        return Response(DocumentSerializer(shop.documents.all(), many=True).data)


class AdminDocumentFileView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminGetShopDocumentFile", responses={200: bytes})
    def get(self, request, id: int):
        doc = get_object_or_404(ShopDocument, pk=id)
        record(
            who=request.user,
            what="shop.document_viewed",
            target=doc.shop,
            after={"document": doc.pk},
        )
        return private_file(doc.file)


class AdminReviewDocumentView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminReviewShopDocument",
        request=ReviewSerializer,
        responses={200: DocumentSerializer, 400: CodeErrorSerializer},
    )
    def post(self, request, id: int):
        doc = get_object_or_404(ShopDocument, pk=id)
        body = ReviewSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            doc = review_document(
                doc,
                approve=body.validated_data["approve"],
                reason=body.validated_data.get("reason", ""),
                by=request.user,
            )
        except DocumentError as error:
            return Response(
                {"code": error.code, "detail": str(error)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(DocumentSerializer(doc).data)


class AdminShopNameView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminDecideShopName",
        request=DecideNameSerializer,
        responses={200: MerchantShopSerializer},
    )
    def post(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        body = DecideNameSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        shop = decide_name(
            shop, approve=body.validated_data["approve"], by=request.user
        )
        return Response(MerchantShopSerializer(shop).data)
