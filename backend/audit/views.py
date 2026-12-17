from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.response import Response

from accounts.permissions import IsAdmin

from .labels import KINDS, kind_filter, target_labels
from .models import AuditLog
from .serializers import AuditLogSerializer


class AdminAuditView(ListAPIView):
    queryset = AuditLog.objects.select_related("who", "who__account").all()
    serializer_class = AuditLogSerializer
    permission_classes = [IsAdmin]

    def get_queryset(self):
        queryset = super().get_queryset()
        one = self.request.query_params.get("id")
        if one is not None:
            # UI30-2: one entry, for links to entries older than the list.
            if not one.isdigit():
                raise ValidationError({"id": "A number."})
            queryset = queryset.filter(pk=int(one))
        target_type = self.request.query_params.get("target_type")
        target_id = self.request.query_params.get("target_id")
        if target_type:
            queryset = queryset.filter(target_type=target_type)
        if target_id:
            queryset = queryset.filter(target_id=target_id)
        kind = self.request.query_params.get("group")
        if kind:
            if kind not in KINDS:
                raise ValidationError({"group": f"One of: {', '.join(KINDS)}."})
            queryset = queryset.filter(kind_filter(kind))
        return queryset

    def list(self, request, *args, **kwargs):
        rows = self.get_queryset()
        limit = request.query_params.get("limit")
        if limit:
            if not limit.isdigit() or not 1 <= int(limit) <= 500:
                raise ValidationError({"limit": "A number from 1 to 500."})
            rows = rows[: int(limit)]
        rows = list(rows)
        context = {**self.get_serializer_context(), "labels": target_labels(rows)}
        return Response(self.get_serializer(rows, many=True, context=context).data)

    @extend_schema(
        operation_id="getAdminAudit",
        summary="List audit entries",
        parameters=[
            OpenApiParameter(
                name="id",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Just this entry.",
            ),
            OpenApiParameter(
                name="target_type",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
            ),
            OpenApiParameter(
                name="target_id",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
            ),
            OpenApiParameter(
                name="group",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                enum=[*KINDS],
                description="Only this kind of action.",
            ),
            OpenApiParameter(
                name="limit",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="At most this many, newest first (1-500).",
            ),
        ],
        responses={
            status.HTTP_200_OK: AuditLogSerializer(many=True),
            status.HTTP_403_FORBIDDEN: OpenApiResponse(
                description="User is not an administrator"
            ),
        },
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)
