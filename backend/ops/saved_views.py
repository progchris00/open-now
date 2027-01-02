"""UI31-6: each admin's saved views (named filter sets) on Shops, Riders and
Complaints. Stored in AdminPreference.dashboard["saved_views"]. A view is
only a page's own query keys: anything else (open=, other sites) is dropped.
"""

from __future__ import annotations

from urllib.parse import parse_qsl, urlencode

from django.http import Http404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import AdminPreference
from accounts.permissions import IsAdmin

PLACE = ("province", "city", "area", "barangay")
PAGES: dict[str, tuple[str, ...]] = {
    "shops": ("status", *PLACE),
    "riders": ("show", *PLACE),
    "complaints": ("tab", "type"),
}
MAX_VIEWS = 10


def clean_query(page: str, query: str) -> str:
    allowed = PAGES[page]
    pairs = [(k, v[:100]) for k, v in parse_qsl(query[:500]) if k in allowed and v]
    return urlencode(pairs)


class SavedViewSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=1, max_length=40)
    query = serializers.CharField(max_length=500, allow_blank=True)


def _stored(user, page: str) -> list[dict]:
    pref = AdminPreference.objects.filter(user=user).first()
    views = (pref.dashboard.get("saved_views") or {}) if pref else {}
    return list(views.get(page, [])) if isinstance(views, dict) else []


class SavedViewsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="getAdminSavedViews",
        responses=SavedViewSerializer(many=True),
    )
    def get(self, request, page: str):
        if page not in PAGES:
            raise Http404
        return Response(_stored(request.user, page))

    @extend_schema(
        operation_id="putAdminSavedViews",
        request=SavedViewSerializer(many=True),
        responses=SavedViewSerializer(many=True),
    )
    def put(self, request, page: str):
        if page not in PAGES:
            raise Http404
        body = SavedViewSerializer(data=request.data, many=True)
        body.is_valid(raise_exception=True)
        views = [
            {"name": v["name"].strip(), "query": clean_query(page, v["query"])}
            for v in body.validated_data
        ]
        if len(views) > MAX_VIEWS:
            raise serializers.ValidationError({"views": f"At most {MAX_VIEWS}."})
        names = [v["name"].lower() for v in views]
        if "" in names or len(set(names)) != len(names):
            raise serializers.ValidationError({"name": "Each view needs its own name."})
        pref, _ = AdminPreference.objects.get_or_create(user=request.user)
        saved = pref.dashboard.get("saved_views")
        saved = dict(saved) if isinstance(saved, dict) else {}
        saved[page] = views
        pref.dashboard = {**pref.dashboard, "saved_views": saved}
        pref.save(update_fields=["dashboard", "updated_at"])
        return Response(views)
