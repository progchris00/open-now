"""N1: the signed-in person's notifications."""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Notification
from .services import mark_read, unread_count

PAGE = 20


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "link", "created_at", "read_at"]


class NotificationPageSerializer(serializers.Serializer):
    results = NotificationSerializer(many=True)
    next_before = serializers.IntegerField(allow_null=True)


class UnreadSerializer(serializers.Serializer):
    unread = serializers.IntegerField()


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="listNotifications",
        parameters=[OpenApiParameter("before", int, required=False)],
        responses={200: NotificationPageSerializer},
    )
    def get(self, request):
        rows = Notification.objects.filter(user=request.user)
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
