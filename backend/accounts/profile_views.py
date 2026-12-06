"""C7: profile endpoints for the signed-in person."""

from __future__ import annotations

from django.contrib.auth import logout
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Address
from .permissions import account_of
from .profile import (
    ProfileError,
    change_number,
    delete_account,
    save_address,
    send_number_code,
)


class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = [
            "id",
            "label",
            "barangay",
            "street",
            "landmark",
            "latitude",
            "longitude",
            "is_default",
        ]
        extra_kwargs = {
            "latitude": {"min_value": -90, "max_value": 90},
            "longitude": {"min_value": -180, "max_value": 180},
        }


class CodeErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()


class NumberSerializer(serializers.Serializer):
    mobile = serializers.CharField(max_length=32)


class NumberChangeSerializer(NumberSerializer):
    code = serializers.CharField(max_length=10)


class DeleteSerializer(serializers.Serializer):
    confirm = serializers.CharField(max_length=20)

    def validate_confirm(self, value):
        if value != "DELETE":
            raise serializers.ValidationError("Type DELETE to confirm.")
        return value


def refused(error: ProfileError) -> Response:
    return Response({"code": error.code, "detail": str(error)}, status=error.status)


class AddressListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="listAddresses", responses={200: AddressSerializer(many=True)}
    )
    def get(self, request):
        return Response(AddressSerializer(request.user.addresses.all(), many=True).data)

    @extend_schema(
        operation_id="addAddress",
        request=AddressSerializer,
        responses={201: AddressSerializer, 409: CodeErrorSerializer},
    )
    def post(self, request):
        body = AddressSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            address = save_address(request.user, body.validated_data)
        except ProfileError as error:
            return refused(error)
        return Response(AddressSerializer(address).data, status=status.HTTP_201_CREATED)


class AddressDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="updateAddress",
        request=AddressSerializer,
        responses={200: AddressSerializer},
    )
    def patch(self, request, id: int):
        address = get_object_or_404(Address, pk=id, user=request.user)
        body = AddressSerializer(address, data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        address = save_address(request.user, body.validated_data, address)
        return Response(AddressSerializer(address).data)

    @extend_schema(operation_id="deleteAddress", responses={204: None})
    def delete(self, request, id: int):
        address = get_object_or_404(Address, pk=id, user=request.user)
        was_default = address.is_default
        address.delete()
        if was_default:
            nxt = request.user.addresses.first()
            if nxt:
                nxt.is_default = True
                nxt.save(update_fields=["is_default"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class NumberCodeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="sendNewNumberCode",
        request=NumberSerializer,
        responses={200: None, 403: CodeErrorSerializer, 409: CodeErrorSerializer},
    )
    def post(self, request):
        body = NumberSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            send_number_code(account_of(request.user), body.validated_data["mobile"])
        except ProfileError as error:
            return refused(error)
        return Response({"sent": True})


class NumberChangeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="changeNumber",
        request=NumberChangeSerializer,
        responses={200: None, 400: CodeErrorSerializer, 403: CodeErrorSerializer},
    )
    def post(self, request):
        body = NumberChangeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            account = change_number(
                account_of(request.user),
                body.validated_data["mobile"],
                body.validated_data["code"],
            )
        except ProfileError as error:
            return refused(error)
        return Response({"mobile": account.mobile})


class DeleteAccountView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="deleteMyAccount",
        request=DeleteSerializer,
        responses={204: None, 409: CodeErrorSerializer},
    )
    def post(self, request):
        body = DeleteSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            delete_account(account_of(request.user))
        except ProfileError as error:
            return refused(error)
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)
