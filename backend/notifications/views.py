"""N1: the signed-in person's notifications."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification
from .services import GROUP_NAMES, group_filter, group_of, mark_read, unread_count

PAGE = 20


class NotificationSerializer(serializers.ModelSerializer):
    # UI39-2: offers, orders, money, support or account (from the kind).
    group = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            "id",
            "kind",
            "group",
            "title",
            "body",
            "link",
            "created_at",
            "read_at",
        ]

    def get_group(self, row) -> str:
        return group_of(row.kind)


class NotificationPageSerializer(serializers.Serializer):
    results = NotificationSerializer(many=True)
    next_before = serializers.IntegerField(allow_null=True)


class UnreadSerializer(serializers.Serializer):
    unread = serializers.IntegerField()


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="listNotifications",
        parameters=[
            OpenApiParameter("before", int, required=False),
            OpenApiParameter(
                "unread", str, required=False, description="1 = unread only"
            ),
            OpenApiParameter("group", str, required=False, enum=list(GROUP_NAMES)),
        ],
        responses={200: NotificationPageSerializer},
    )
    def get(self, request):
        rows = Notification.objects.filter(user=request.user)
        if request.query_params.get("unread") == "1":
            rows = rows.filter(read_at__isnull=True)
        q = group_filter(request.query_params.get("group", ""))
        if q is not None:
            rows = rows.filter(q)
        before = request.query_params.get("before")
        if before and before.isdigit():
            rows = rows.filter(pk__lt=int(before))
        page = list(rows.order_by("-pk")[: PAGE + 1])
        more = len(page) > PAGE
        page = page[:PAGE]
        return Response(
            {
                "results": NotificationSerializer(page, many=True).data,
                "next_before": page[-1].pk if more else None,
            }
        )


class UnreadCountView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="countUnreadNotifications", responses={200: UnreadSerializer}
    )
    def get(self, request):
        return Response({"unread": unread_count(request.user)})


class ReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="readNotification", request=None, responses={200: UnreadSerializer}
    )
    def post(self, request, id: int):
        get_object_or_404(Notification, pk=id, user=request.user)
        mark_read(request.user, [id])
        return Response({"unread": unread_count(request.user)})


class UnreadView(APIView):
    """UI40-1: mark one notification unread again."""

    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="unreadNotification",
        request=None,
        responses={200: UnreadSerializer},
    )
    def post(self, request, id: int):
        get_object_or_404(Notification, pk=id, user=request.user)
        Notification.objects.filter(pk=id, user=request.user).update(read_at=None)
        return Response({"unread": unread_count(request.user)})


class NotificationView(APIView):
    """UI40-1: remove one of my notifications (a personal inbox row)."""

    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="removeNotification", responses={204: None})
    def delete(self, request, id: int):
        get_object_or_404(Notification, pk=id, user=request.user).delete()
        return Response(status=204)


class ReadAllView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="readAllNotifications",
        request=None,
        responses={200: UnreadSerializer},
    )
    def post(self, request):
        mark_read(request.user)
        return Response({"unread": 0})
