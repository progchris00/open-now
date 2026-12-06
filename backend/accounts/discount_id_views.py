"""C8: the customer's Senior/PWD IDs, the shop's and admin's view of them."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.log import record
from core.private_files import private_file

from .discount_ids import DiscountIdError, shop_can_see, upload_id
from .models import DiscountId
from .permissions import IsAdmin, IsMerchant


class DiscountIdSerializer(serializers.ModelSerializer):
    class Meta:
        model = DiscountId
        fields = ["id", "kind", "name_on_id", "status", "reason", "uploaded_at"]


class UploadIdSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=DiscountId.Kind.choices)
    name_on_id = serializers.CharField(min_length=2, max_length=120)
    photo = serializers.FileField()
    consent = serializers.BooleanField()

    def validate_consent(self, value):
        if not value:
            raise serializers.ValidationError(
                "Agree that Openow and the shop may view this ID to check the discount."
            )
        return value


class DiscountIdListView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    @extend_schema(
        operation_id="listDiscountIds", responses={200: DiscountIdSerializer(many=True)}
    )
    def get(self, request):
        rows = DiscountId.objects.filter(user=request.user, deleted_at__isnull=True)
        return Response(DiscountIdSerializer(rows, many=True).data)

    @extend_schema(
        operation_id="uploadDiscountId",
        request={"multipart/form-data": UploadIdSerializer},
        responses={201: DiscountIdSerializer},
    )
    def post(self, request):
        body = UploadIdSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            row = upload_id(
                request.user,
                kind=body.validated_data["kind"],
                name_on_id=body.validated_data["name_on_id"],
                upload=body.validated_data["photo"],
            )
        except DiscountIdError as error:
            return Response(
                {"code": error.code, "detail": str(error)}, status=error.status
            )
        return Response(DiscountIdSerializer(row).data, status=status.HTTP_201_CREATED)


class DiscountIdDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="deleteDiscountId", responses={204: None})
    def delete(self, request, id: int):
        row = get_object_or_404(
            DiscountId, pk=id, user=request.user, deleted_at__isnull=True
        )
        row.deleted_at = timezone.now()
        row.save(update_fields=["deleted_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyDiscountIdFileView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="getMyDiscountIdFile", responses={200: bytes})
    def get(self, request, id: int):
        row = get_object_or_404(
            DiscountId, pk=id, user=request.user, deleted_at__isnull=True
        )
        return private_file(row.photo)


class ShopDiscountIdFileView(APIView):
    """The shop sees the ID of its own order, until 7 days after it ends."""

    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getOrderDiscountIdFile", responses={200: bytes})
    def get(self, request, id: int):
        from orders.merchant_views import shop_orders

        order = get_object_or_404(shop_orders(request.user), pk=id)
        if not shop_can_see(order):
            return Response(status=status.HTTP_404_NOT_FOUND)
        record(who=request.user, what="discount_id.viewed", target=order)
        return private_file(order.discount_id_used.photo)


class AdminDiscountIdFileView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminGetDiscountIdFile", responses={200: bytes})
    def get(self, request, id: int):
        row = get_object_or_404(DiscountId, pk=id)
        record(who=request.user, what="discount_id.viewed", target=row)
        return private_file(row.photo)
