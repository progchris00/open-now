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

STATUSES = ("active", "paused", "disabled")


class CustomerStatusSerializer(serializers.Serializer):
    # UI58: status (active, paused, disabled); the older active flag still works.
    status = serializers.ChoiceField(choices=STATUSES, required=False)
    active = serializers.BooleanField(required=False)
    reason = serializers.CharField(
        max_length=300, allow_blank=True, default="", trim_whitespace=True
    )

    def validate(self, data):
        if "status" not in data:
            if "active" not in data:
                raise serializers.ValidationError(
                    {"status": "Choose active, paused or disabled."}
                )
            data["status"] = "active" if data["active"] else "disabled"
        if data["status"] != "active" and not data["reason"]:
            raise serializers.ValidationError({"reason": "Say why."})
        return data


class CustomerStatusResultSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    status = serializers.CharField()
    active = serializers.BooleanField()
    reason = serializers.CharField()


WHAT = {
    "active": "customer.enabled",
    "paused": "customer.paused",
    "disabled": "customer.disabled",
}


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
        to = body.validated_data["status"]
        active = to == "active"
        reason = "" if active else body.validated_data["reason"]
        with transaction.atomic():
            account = get_object_or_404(
                Account.objects.select_for_update().select_related("user"),
                pk=id,
                role=Account.Role.CUSTOMER,
            )
            before = account.status
            account.status = to
            # The status reason (disabled or paused), shown to the person.
            account.disabled_reason = reason
            account.save(update_fields=["status", "disabled_reason"])
            # A paused customer stays signed in (they just can't order).
            account.user.is_active = to != "disabled"
            account.user.save(update_fields=["is_active"])
            if to == "disabled":
                end_sessions(account.user_id)
            record(
                who=request.user,
                what=WHAT[to],
                target=account,
                before={"status": before},
                after={"status": to, "reason": reason},
            )
        return Response(
            {"id": account.pk, "status": to, "active": active, "reason": reason}
        )
