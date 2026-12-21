from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.response import Response

from accounts.permissions import IsAdmin

from .labels import KINDS, kind_filter, target_label_search, target_labels
from .models import AuditLog
from .serializers import AuditLogSerializer

MANILA = ZoneInfo("Asia/Manila")


def _day(params, name: str) -> date | None:
    raw = params.get(name)
    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError:
        raise ValidationError({name: "A date, YYYY-MM-DD."}) from None


def _manila_midnight(day: date) -> datetime:
    return datetime(day.year, day.month, day.day, tzinfo=MANILA)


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
        queryset = self._search(queryset)
        who = self.request.query_params.get("who")
        if who is not None:
            # UI36-3: one admin's actions (their account id, as on Admin team).
            if not who.isdigit():
                raise ValidationError({"who": "A number."})
            queryset = queryset.filter(who__account__pk=int(who))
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

    def _search(self, queryset):
        """UI31-1: search and dates over the whole log, not just one page."""
        params = self.request.query_params
        q = (params.get("q") or "").strip()
        codes = [c for c in (params.get("what") or "").split(",") if c][:50]
        if q:
            if not 2 <= len(q) <= 100:
                raise ValidationError({"q": "2 to 100 characters."})
            match = (
                Q(who__account__name__icontains=q)
                | Q(who__username__icontains=q)
                | Q(what__icontains=q)
                | Q(target_id=q)
                | target_label_search(q)
            )
            digits = "".join(ch for ch in q if ch.isdigit())
            if len(digits) >= 4:
                match |= Q(who__account__mobile__contains=digits)
            if codes:
                match |= Q(what__in=codes)
            queryset = queryset.filter(match)
        elif codes:
            # UI43-2: without a search phrase, `what` lists only those actions.
            queryset = queryset.filter(what__in=codes)
        start, end = _day(params, "start"), _day(params, "end")
        if start and end and start > end:
            raise ValidationError({"end": "On or after the start."})
        if start:
            queryset = queryset.filter(when__gte=_manila_midnight(start))
        if end:
            queryset = queryset.filter(
                when__lt=_manila_midnight(end + timedelta(days=1))
            )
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
                name="q",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Search who, the action and the target (2-100 characters).",
            ),
            OpenApiParameter(
                name="who",
                type=int,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Only this admin's actions (account id).",
            ),
            OpenApiParameter(
                name="what",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Comma-separated action codes that also match.",
            ),
            OpenApiParameter(
                name="start",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="First day, YYYY-MM-DD (Manila).",
            ),
            OpenApiParameter(
                name="end",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="Last day, YYYY-MM-DD (Manila).",
            ),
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
