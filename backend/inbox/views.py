"""UI16-5: the admin inbox and the shop's or rider's "Openow support"."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import JSONParser, MultiPartParser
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
    party_users,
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
    photo_url = serializers.SerializerMethodField()

    def get_author(self, message) -> str:
        return author_label(message)

    def get_photo_url(self, message) -> str | None:
        return f"/api/support-photos/{message.pk}" if message.photo else None


class SupportSendSerializer(serializers.Serializer):
    body = serializers.CharField(
        max_length=1000, trim_whitespace=True, required=False, allow_blank=True
    )
    # UI18-3: JPEG, PNG or WebP; checked and compressed on the server.
    photo = serializers.FileField(required=False)

    def validate(self, attrs):
        if not (attrs.get("body") or "").strip() and not attrs.get("photo"):
            raise ValidationError({"body": "Write a message or add a photo."})
        return attrs


def deliver(request, thread, side):
    """Send text and/or a photo; a bad photo is a 400 with its code."""
    from core.images import ImageError

    body = SupportSendSerializer(data=request.data)
    body.is_valid(raise_exception=True)
    try:
        message = send(
            thread,
            request.user,
            body.validated_data.get("body", ""),
            side=side,
            photo=body.validated_data.get("photo"),
        )
    except ImageError as error:
        return Response({"code": error.code, "detail": str(error)}, status=400)
    except InboxError as error:
        return refused(error)
    return Response(
        SupportMessageSerializer(message).data, status=status.HTTP_201_CREATED
    )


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
        if t.account_id:
            return "customer"
        return "shop" if t.shop_id else "rider"

    def get_party_id(self, t) -> int:
        return t.shop_id or t.rider_id or t.account_id

    def get_party_name(self, t) -> str:
        return party_name(t)

    def get_last_message(self, t) -> str:
        last = t.messages.order_by("-created_at", "-pk").first()
        if last is None:
            return ""
        return last.body[:120] or "📷 Photo"

    def get_unread(self, t) -> int:
        return unread(t, Message.Side.ADMIN)

    def get_read_only(self, t) -> bool:
        return read_only(t)


class SupportUnreadSerializer(serializers.Serializer):
    unread = serializers.IntegerField()


class SupportOwnThreadSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    read_only = serializers.BooleanField()
    # UI20-4: when Openow last read it ("Seen ✓✓" on the shop's side).
    admin_read_at = serializers.DateTimeField(allow_null=True)
    # UI39-3: when you last read it, before this load (the "New messages" line).
    last_read_at = serializers.DateTimeField(allow_null=True)
    messages = SupportMessageSerializer(many=True)


def refused(error: InboxError) -> Response:
    return Response({"code": error.code, "detail": str(error)}, status=error.status)


def threads():
    return Thread.objects.select_related("shop", "rider", "account")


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
    parser_classes = [JSONParser, MultiPartParser]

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
        request={
            "application/json": SupportSendSerializer,
            "multipart/form-data": SupportSendSerializer,
        },
        responses={201: SupportMessageSerializer},
    )
    def post(self, request, id: int):
        thread = get_object_or_404(threads(), pk=id)
        return deliver(request, thread, Message.Side.ADMIN)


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
    parser_classes = [JSONParser, MultiPartParser]

    @extend_schema(
        operation_id="supportChat",
        parameters=[
            OpenApiParameter("as", str, required=False, enum=["shop", "rider"])
        ],
        responses={200: SupportOwnThreadSerializer},
    )
    def get(self, request):
        thread = mine(request)
        last_read_at = thread.party_read_at
        mark_read(thread, Message.Side.PARTY)
        rows = list(
            thread.messages.select_related("author__account").order_by(
                "created_at", "pk"
            )[:500]
        )
        return Response(
            SupportOwnThreadSerializer(
                {
                    "id": thread.pk,
                    "read_only": read_only(thread),
                    "admin_read_at": thread.admin_read_at,
                    "last_read_at": last_read_at,
                    "messages": rows,
                }
            ).data
        )

    @extend_schema(
        operation_id="supportChatSend",
        parameters=[
            OpenApiParameter("as", str, required=False, enum=["shop", "rider"])
        ],
        request={
            "application/json": SupportSendSerializer,
            "multipart/form-data": SupportSendSerializer,
        },
        responses={201: SupportMessageSerializer},
    )
    def post(self, request):
        thread = mine(request)
        return deliver(request, thread, Message.Side.PARTY)


class OwnUnreadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="supportChatUnread", responses={200: SupportUnreadSerializer}
    )
    def get(self, request):
        thread = mine(request)
        return Response({"unread": unread(thread, Message.Side.PARTY)})


class SupportPhotoView(APIView):
    """UI18-3: a message's photo, for admins and the thread's shop or rider."""

    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="supportPhoto", responses={200: None})
    def get(self, request, id: int):
        from django.http import Http404

        from core.private_files import private_file

        message = get_object_or_404(Message.objects.select_related("thread"), pk=id)
        allowed = IsAdmin().has_permission(request, self) or request.user in (
            party_users(message.thread)
        )
        if not message.photo or not allowed:
            raise Http404
        return private_file(message.photo)


def typing_allowed(user) -> bool:
    """UI20-4: at most one typing hint a second per person (the browser sends
    one every 3 s, plus one when a new message starts)."""
    from django.core.cache import cache

    return cache.add(f"inbox-typing:{user.pk}", 1, timeout=1)


class AdminTypingView(APIView):
    """UI20-4: tell the shop or rider that Openow is typing (no storage)."""

    permission_classes = [IsAdmin]

    @extend_schema(operation_id="adminInboxTyping", request=None, responses={204: None})
    def post(self, request, id: int):
        from core.events import to_user

        thread = get_object_or_404(threads(), pk=id)
        if typing_allowed(request.user):
            for person in party_users(thread):
                to_user(person, "typing")
        return Response(status=status.HTTP_204_NO_CONTENT)


class OwnTypingView(APIView):
    """UI20-4: tell the admins this shop or rider is typing."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="supportChatTyping", request=None, responses={204: None}
    )
    def post(self, request):
        from core.events import to_admins

        thread = mine(request)
        if typing_allowed(request.user):
            to_admins(f"typing|{thread.pk}")
        return Response(status=status.HTTP_204_NO_CONTENT)
