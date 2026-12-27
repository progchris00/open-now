"""UI57: customer service for a disabled customer, from the locked screen.

A disabled customer can't sign in, so the sign-in refusal (sent only after a
correct SMS code, which proves the number) carries a signed token. It opens
the person's own customer-service thread for two hours, and only while the
account is still disabled.
"""

from __future__ import annotations

from django.core import signing
from django.db.models import Q
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from inbox.views import SupportMessageSerializer

from .models import Account

SALT = "locked-support"
MAX_AGE = 2 * 60 * 60
PER_DAY = 30


def make_token(account: Account) -> str:
    return signing.dumps({"a": account.pk}, salt=SALT)


def account_for(token: str) -> Account | None:
    try:
        data = signing.loads(token or "", salt=SALT, max_age=MAX_AGE)
    except signing.BadSignature:
        return None
    return Account.objects.filter(
        Q(pk=data.get("a")), status=Account.Status.DISABLED, role=Account.Role.CUSTOMER
    ).first()


def refused() -> Response:
    return Response(
        {
            "code": "locked_support",
            "detail": "Sign in again to message customer service.",
        },
        status=status.HTTP_403_FORBIDDEN,
    )


class LockedSendSerializer(serializers.Serializer):
    token = serializers.CharField()
    body = serializers.CharField(max_length=1000, allow_blank=True)


class LockedChatSerializer(serializers.Serializer):
    messages = SupportMessageSerializer(many=True)


class LockedSupportView(APIView):
    permission_classes = [AllowAny]
    authentication_classes: list = []

    @extend_schema(
        operation_id="lockedSupportChat",
        parameters=[OpenApiParameter("token", str, required=True)],
        responses={200: LockedChatSerializer},
    )
    def get(self, request):
        from inbox.models import Message
        from inbox.services import mark_read, thread_for_account

        account = account_for(request.query_params.get("token", ""))
        if account is None:
            return refused()
        thread = thread_for_account(account)
        mark_read(thread, Message.Side.PARTY)
        rows = thread.messages.select_related("author__account").order_by(
            "created_at", "pk"
        )[:200]
        return Response({"messages": SupportMessageSerializer(rows, many=True).data})

    @extend_schema(
        operation_id="lockedSupportSend",
        request=LockedSendSerializer,
        responses={201: SupportMessageSerializer},
    )
    def post(self, request):
        from inbox.models import Message
        from inbox.services import InboxError, send, thread_for_account

        body = LockedSendSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        account = account_for(body.validated_data["token"])
        if account is None:
            return refused()
        thread = thread_for_account(account)
        since = timezone.now() - timezone.timedelta(days=1)
        if (
            thread.messages.filter(
                side=Message.Side.PARTY, created_at__gte=since
            ).count()
            >= PER_DAY
        ):
            return Response(
                {
                    "code": "too_many",
                    "detail": "Too many messages today. Openow will reply here.",
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        try:
            message = send(
                thread,
                account.user,
                body.validated_data["body"],
                side=Message.Side.PARTY,
            )
        except InboxError as error:
            return Response(
                {"code": error.code, "detail": str(error)}, status=error.status
            )
        return Response(
            SupportMessageSerializer(message).data, status=status.HTTP_201_CREATED
        )
