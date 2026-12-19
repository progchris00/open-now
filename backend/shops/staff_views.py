"""A6: staff endpoints. Admins add and change staff; owners list and disable."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin, IsMerchant
from catalog.models import Shop, ShopMember
from catalog.services import merchant_shop, require_role

from .staff import StaffError, add_staff, change_member


class MemberSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="user.account.name", default="")
    mobile = serializers.CharField(source="user.account.mobile", default="")

    class Meta:
        model = ShopMember
        fields = ["id", "name", "mobile", "role", "active", "created_at"]


class AddStaffSerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=20)
    name = serializers.CharField(max_length=120)
    role = serializers.ChoiceField(choices=["manager", "staff"])


class ChangeStaffSerializer(serializers.Serializer):
    active = serializers.BooleanField(required=False)
    role = serializers.ChoiceField(choices=["manager", "staff"], required=False)


class StaffErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()


def refused(error: StaffError) -> Response:
    code = 400 if error.code in ("invalid_mobile", "not_allowed") else 409
    return Response({"code": error.code, "detail": str(error)}, status=code)


def members(shop: Shop):
    return shop.members.select_related("user__account").order_by("pk")


class AdminShopStaffView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminListShopStaff", responses={200: MemberSerializer(many=True)}
    )
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        return Response(MemberSerializer(members(shop), many=True).data)

    @extend_schema(
        operation_id="adminAddShopStaff",
        request=AddStaffSerializer,
        responses={
            201: MemberSerializer,
            400: StaffErrorSerializer,
            409: StaffErrorSerializer,
        },
    )
    def post(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        body = AddStaffSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            member = add_staff(shop, by=request.user, **body.validated_data)
        except StaffError as error:
            return refused(error)
        return Response(MemberSerializer(member).data, status=status.HTTP_201_CREATED)


class AdminShopMemberView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminChangeShopStaff",
        request=ChangeStaffSerializer,
        responses={
            200: MemberSerializer,
            400: StaffErrorSerializer,
            409: StaffErrorSerializer,
        },
    )
    def patch(self, request, id: int, member: int):
        found = get_object_or_404(ShopMember, pk=member, shop_id=id)
        body = ChangeStaffSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            found = change_member(found, by=request.user, **body.validated_data)
        except StaffError as error:
            return refused(error)
        return Response(MemberSerializer(found).data)


class MerchantStaffView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="merchantListStaff", responses={200: MemberSerializer(many=True)}
    )
    def get(self, request):
        require_role(request.user, "owner")
        shop = merchant_shop(request.user)
        if shop is None:
            return Response([])
        return Response(MemberSerializer(members(shop), many=True).data)


class MerchantDisableStaffView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="merchantDisableStaff",
        request=None,
        responses={200: MemberSerializer, 400: StaffErrorSerializer},
    )
    def post(self, request, member: int):
        require_role(request.user, "owner")
        shop = merchant_shop(request.user)
        found = get_object_or_404(ShopMember, pk=member, shop=shop)
        try:
            found = change_member(found, by=request.user, active=False)
        except StaffError as error:
            return refused(error)
        return Response(MemberSerializer(found).data)
