"""UI56: an admin disables or restores a customer account, with a reason.

The person is signed out at once; when they try to sign in again they see
"Your account has been disabled" and the reason. Only customer accounts are
handled here: riders and shops are disabled through their own status, and
admins through the team page.
"""

from __future__ import annotations

from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from audit.log import record

from .management.commands.reset_admin_mfa import end_sessions
from .models import Account


class CustomerStatusSerializer(serializers.Serializer):
    active = serializers.BooleanField()
    reason = serializers.CharField(
        max_length=300, allow_blank=True, default="", trim_whitespace=True
    )

    def validate(self, data):
        if not data["active"] and not data["reason"]:
            raise serializers.ValidationError(
                {"reason": "Say why the account is disabled."}
            )
        return data


class CustomerStatusResultSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    active = serializers.BooleanField()
    reason = serializers.CharField()


class AdminCustomerStatusView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSetCustomerStatus",
        request=CustomerStatusSerializer,
        responses={200: CustomerStatusResultSerializer},
    )
    def post(self, request, id: int):
        body = CustomerStatusSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        active = body.validated_data["active"]
        reason = "" if active else body.validated_data["reason"]
        with transaction.atomic():
            account = get_object_or_404(
                Account.objects.select_for_update().select_related("user"),
                pk=id,
                role=Account.Role.CUSTOMER,
            )
            before = account.status
            account.status = (
                Account.Status.ACTIVE if active else Account.Status.DISABLED
            )
            account.disabled_reason = reason
            account.save(update_fields=["status", "disabled_reason"])
            account.user.is_active = active
            account.user.save(update_fields=["is_active"])
            if not active:
                end_sessions(account.user_id)
            record(
                who=request.user,
                what="customer.enabled" if active else "customer.disabled",
                target=account,
                before={"status": before},
                after={"status": account.status, "reason": reason},
            )
        return Response({"id": account.pk, "active": active, "reason": reason})
