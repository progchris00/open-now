"""UI7-6: each admin chooses the dashboard's figures (2-6) and cash panel (1-4).

Stored per admin (accounts.AdminPreference), so the choice follows them to any
device. Keys no longer offered are dropped on read; empty falls back to the
defaults.
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import AdminPreference
from accounts.permissions import IsAdmin

FIGURES = [
    "orders",
    "sales",
    "delivery_minutes",
    "cancelled_share",
    "avg_order_value",
    "open_orders",
    "waiting_for_rider",
    "riders_online",
    "new_customers",
    "repeat_rate",
]
CASH = [
    "cash_with_riders",
    "bills_collected_this_month",
    "bills_due",
    "bills_overdue",
    "payments_to_check",
    "refunds_this_month",
]
DEFAULT_FIGURES = FIGURES[:4]
DEFAULT_CASH = CASH[:3]
LIMITS = {"figures": (2, 6), "cash": (1, 4)}


def _clean(saved: object, known: list[str], default: list[str], low: int) -> list[str]:
    keys = [k for k in saved if k in known] if isinstance(saved, list) else []
    keys = list(dict.fromkeys(keys))
    return keys if len(keys) >= low else list(default)


def dashboard_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = pref.dashboard if pref else {}
    return {
        "figures": _clean(saved.get("figures"), FIGURES, DEFAULT_FIGURES, 2),
        "cash": _clean(saved.get("cash"), CASH, DEFAULT_CASH, 1),
    }


class DashboardPreferenceSerializer(serializers.Serializer):
    figures = serializers.ListField(child=serializers.ChoiceField(choices=FIGURES))
    cash = serializers.ListField(child=serializers.ChoiceField(choices=CASH))

    def validate(self, attrs):
        for field, (low, high) in LIMITS.items():
            keys = attrs[field]
            if len(set(keys)) != len(keys):
                raise serializers.ValidationError({field: "Each one only once."})
            if not low <= len(keys) <= high:
                raise serializers.ValidationError({field: f"Choose {low} to {high}."})
        return attrs


class DashboardPreferenceView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        operation_id="adminDashboardPreference", responses=DashboardPreferenceSerializer
    )
    def get(self, request):
        return Response(dashboard_for(request.user))

    @extend_schema(
        operation_id="adminSetDashboardPreference",
        request=DashboardPreferenceSerializer,
        responses=DashboardPreferenceSerializer,
    )
    def put(self, request):
        body = DashboardPreferenceSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        AdminPreference.objects.update_or_create(
            user=request.user, defaults={"dashboard": dict(body.validated_data)}
        )
        return Response(dashboard_for(request.user))
