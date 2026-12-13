"""UI16-5: the admin inbox and the shop's or rider's "Openow support"."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdmin
from catalog.models import Shop
from riders.models import Rider

from .models import Message, Thread
from .services import (
    InboxError,
    author_label,
    mark_read,
    own_thread,
    party_name,
    read_only,
    send,
    thread_for_rider,
    thread_for_shop,
    unread,
)


class SupportMessageSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    side = serializers.CharField()
    author = serializers.SerializerMethodField()
    body = serializers.CharField()
    created_at = serializers.DateTimeField()

    def get_author(self, message) -> str:
        return author_label(message)


class SupportSendSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=1000, trim_whitespace=True)


class SupportThreadSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    party_kind = serializers.SerializerMethodField()
    party_id = serializers.SerializerMethodField()
    party_name = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    last_at = serializers.DateTimeField(source="last_message_at", allow_null=True)
    unread = serializers.SerializerMethodField()
    read_only = serializers.SerializerMethodField()
    # UI19-1: Messenger details.
    last_side = serializers.SerializerMethodField()
    party_read_at = serializers.DateTimeField(allow_null=True)
    photo = serializers.SerializerMethodField()

    def get_last_side(self, t) -> str:
        last = t.messages.order_by("-created_at", "-pk").first()
        return last.side if last else ""

    def get_photo(self, t) -> str | None:
        shop = t.shop if t.shop_id else None
        return shop.photo.url if shop and shop.photo else None

    def get_party_kind(self, t) -> str:
        return "shop" if t.shop_id else "rider"

    def get_party_id(self, t) -> int:
        return t.shop_id or t.rider_id

    def get_party_name(self, t) -> str:
        return party_name(t)

    def get_last_message(self, t) -> str:
        last = t.messages.order_by("-created_at", "-pk").first()
        return last.body[:120] if last else ""

    def get_unread(self, t) -> int:
        return unread(t, Message.Side.ADMIN)

    def get_read_only(self, t) -> bool:
        return read_only(t)


class SupportUnreadSerializer(serializers.Serializer):
    unread = serializers.IntegerField()


class SupportOwnThreadSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    read_only = serializers.BooleanField()
    messages = SupportMessageSerializer(many=True)


def refused(error: InboxError) -> Response:
    return Response({"code": error.code, "detail": str(error)}, status=error.status)


def threads():
    return Thread.objects.select_related("shop", "rider")


class AdminThreadListView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminInboxThreads",
        parameters=[OpenApiParameter("q", str, required=False)],
        responses={200: SupportThreadSerializer(many=True)},
    )
    def get(self, request):
        rows = threads().filter(last_message_at__isnull=False)
        q = (request.query_params.get("q") or "").strip()
        if q:
            from django.db.models import Q

            rows = rows.filter(Q(shop__name__icontains=q) | Q(rider__name__icontains=q))
        return Response(SupportThreadSerializer(rows[:200], many=True).data)


class AdminThreadForView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminInboxThreadFor",
        parameters=[
            OpenApiParameter("shop", int, required=False),
            OpenApiParameter("rider", int, required=False),
        ],
        responses={200: SupportThreadSerializer},
    )
    def get(self, request):
        shop, rider = (
            request.query_params.get("shop"),
            request.query_params.get("rider"),
        )
        if shop and shop.isdigit():
            thread = thread_for_shop(get_object_or_404(Shop, pk=int(shop)))
        elif rider and rider.isdigit():
            thread = thread_for_rider(get_object_or_404(Rider, pk=int(rider)))
        else:
            raise ValidationError({"shop": "A shop or a rider."})
        return Response(SupportThreadSerializer(thread).data)


class AdminMessagesView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminInboxMessages",
        responses={200: SupportMessageSerializer(many=True)},
    )
    def get(self, request, id: int):
        thread = get_object_or_404(threads(), pk=id)
        mark_read(thread, Message.Side.ADMIN)
        rows = thread.messages.select_related("author__account").order_by(
            "created_at", "pk"
        )
        return Response(SupportMessageSerializer(rows[:500], many=True).data)

    @extend_schema(
        operation_id="adminInboxSend",
        request=SupportSendSerializer,
        responses={201: SupportMessageSerializer},
    )
    def post(self, request, id: int):
        thread = get_object_or_404(threads(), pk=id)
        body = SupportSendSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            message = send(
                thread,
                request.user,
                body.validated_data["body"],
                side=Message.Side.ADMIN,
            )
        except InboxError as error:
            return refused(error)
        return Response(
            SupportMessageSerializer(message).data, status=status.HTTP_201_CREATED
        )


class AdminUnreadView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminInboxUnread", responses={200: SupportUnreadSerializer}
    )
    def get(self, request):
        total = sum(
            unread(t, Message.Side.ADMIN)
            for t in threads().filter(last_message_at__isnull=False)[:500]
        )
        return Response({"unread": total})


def mine(request) -> Thread:
    thread = own_thread(request.user, request.query_params.get("as", ""))
    if thread is None:
        raise PermissionDenied("Only shops and riders have Openow support here.")
    return thread


class OwnThreadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="supportChat",
        parameters=[
            OpenApiParameter("as", str, required=False, enum=["shop", "rider"])
        ],
        responses={200: SupportOwnThreadSerializer},
    )
    def get(self, request):
        thread = mine(request)
        mark_read(thread, Message.Side.PARTY)
        rows = list(
            thread.messages.select_related("author__account").order_by(
                "created_at", "pk"
            )[:500]
        )
        return Response(
            SupportOwnThreadSerializer(
                {"id": thread.pk, "read_only": read_only(thread), "messages": rows}
            ).data
        )

    @extend_schema(
        operation_id="supportChatSend",
        request=SupportSendSerializer,
        responses={201: SupportMessageSerializer},
    )
    def post(self, request):
        thread = mine(request)
        body = SupportSendSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        try:
            message = send(
                thread,
                request.user,
                body.validated_data["body"],
                side=Message.Side.PARTY,
            )
        except InboxError as error:
            return refused(error)
        return Response(
            SupportMessageSerializer(message).data, status=status.HTTP_201_CREATED
        )


class OwnUnreadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="supportChatUnread", responses={200: SupportUnreadSerializer}
    )
    def get(self, request):
        thread = mine(request)
        return Response({"unread": unread(thread, Message.Side.PARTY)})
