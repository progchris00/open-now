"""UI8-1: one admin search over orders, shops, riders, customers and areas.

At least 2 characters, at most 5 results per type (with the total), indexed
lookups only, 30 searches a minute per admin. Mobile numbers match in any
format (0917..., 917..., +63 917...). The query text is never logged.
"""

from __future__ import annotations

import re

from django.core.cache import cache
from django.db.models import Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Account
from accounts.permissions import IsAdmin
from catalog.models import Area, Shop
from orders.models import Order
from riders.models import Rider

SERVER_TYPES = ["order", "shop", "rider", "customer", "area"]
PER_TYPE = 5
PER_MINUTE = 30


def _digits(q: str) -> str | None:
    """The local part of a typed mobile number ("0917 123" -> "917123"), if any."""
    raw = re.sub(r"[\s\-()]", "", q)
    if not re.fullmatch(r"\+?\d{4,13}", raw):
        return None
    raw = raw.lstrip("+")
    if raw.startswith("63"):
        raw = raw[2:]
    return raw.lstrip("0") or None


def _group(kind: str, rows, total: int, item) -> dict:
    return {"type": kind, "total": total, "items": [item(r) for r in rows[:PER_TYPE]]}


def search(q: str, types: list[str]) -> list[dict]:
    digits = _digits(q)
    order_id = re.fullmatch(r"#?(\d{1,9})", q.strip())
    groups: list[dict] = []

    if "order" in types:
        query = Q(shop__name__icontains=q)
        if order_id:
            query |= Q(pk=int(order_id.group(1)))
        if digits:
            query |= Q(customer_mobile__contains=digits)
        rows = (
            Order.objects.filter(query).select_related("shop").order_by("-created_at")
        )
        groups.append(
            _group(
                "order",
                rows,
                rows.count(),
                lambda o: {
                    "label": f"Order #{o.pk}",
                    "detail": f"{o.shop.name} · {o.get_status_display()}",
                    "href": f"/admin/orders?open=order-{o.pk}",
                },
            )
        )
    if "shop" in types:
        query = Q(name__icontains=q)
        if digits:
            query |= Q(owner__account__mobile__contains=digits)
        rows = Shop.objects.filter(query).select_related("area").order_by("name")
        groups.append(
            _group(
                "shop",
                rows,
                rows.count(),
                lambda s: {
                    "label": s.name,
                    "detail": f"{s.area.name} · {s.get_status_display()}",
                    "href": "/admin/approvals"
                    if s.status == Shop.Status.PENDING
                    else "/admin/shops-today",
                },
            )
        )
    if "rider" in types:
        query = Q(name__icontains=q) | Q(user__account__name__icontains=q)
        if digits:
            query |= Q(user__account__mobile__contains=digits)
        rows = Rider.objects.filter(query).select_related("area").order_by("name")
        groups.append(
            _group(
                "rider",
                rows,
                rows.count(),
                lambda r: {
                    "label": r.name or "Rider",
                    "detail": f"{r.area.name} · {r.get_status_display()}",
                    "href": "/admin/approvals"
                    if r.status == Rider.Status.PENDING
                    else "/admin/orders",
                },
            )
        )
    if "customer" in types:
        query = Q(name__icontains=q)
        if digits:
            query |= Q(mobile__contains=digits)
        rows = Account.objects.filter(query, role="customer").order_by("name", "pk")
        groups.append(
            _group(
                "customer",
                rows,
                rows.count(),
                lambda a: {
                    "label": a.name or a.mobile,
                    "detail": a.mobile,
                    "href": f"/admin/audit?q={a.mobile}",
                },
            )
        )
    if "area" in types:
        rows = Area.objects.filter(Q(name__icontains=q) | Q(province__icontains=q))
        groups.append(
            _group(
                "area",
                rows,
                rows.count(),
                lambda a: {
                    "label": a.name,
                    "detail": a.province,
                    "href": "/admin/areas",
                },
            )
        )
    return [g for g in groups if g["total"]]


class SearchItemSerializer(serializers.Serializer):
    label = serializers.CharField()
    detail = serializers.CharField()
    href = serializers.CharField()


class SearchGroupSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=SERVER_TYPES)
    total = serializers.IntegerField()
    items = SearchItemSerializer(many=True)


class SearchResultSerializer(serializers.Serializer):
    groups = SearchGroupSerializer(many=True)


class AdminSearchView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminSearch",
        summary="Search orders, shops, riders, customers and areas",
        parameters=[
            OpenApiParameter("q", str, OpenApiParameter.QUERY, required=True),
            OpenApiParameter(
                "types",
                str,
                OpenApiParameter.QUERY,
                required=False,
                description="Comma-separated: order,shop,rider,customer,area.",
            ),
        ],
        responses=SearchResultSerializer,
    )
    def get(self, request):
        q = (request.query_params.get("q") or "").strip()[:80]
        if len(q) < 2:
            raise ValidationError({"q": "Type at least 2 characters."})
        key = f"admin-search-rate:{request.user.pk}"
        cache.add(key, 0, 60)
        if cache.incr(key) > PER_MINUTE:
            return Response(
                {"detail": "Too many searches. Wait a minute."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        raw = request.query_params.get("types")
        types = (
            [t for t in raw.split(",") if t in SERVER_TYPES] if raw else SERVER_TYPES
        )
        return Response({"groups": search(q, types)})
