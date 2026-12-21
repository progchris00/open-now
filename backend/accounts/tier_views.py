"""T1: GET /api/me/tier for the customer's Account page."""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import tiers


class MyTierSerializer(serializers.Serializer):
    tier = serializers.ChoiceField(choices=tiers.TIERS)
    counted_orders = serializers.IntegerField()
    next_tier = serializers.ChoiceField(choices=tiers.TIERS, allow_null=True)
    orders_to_next = serializers.IntegerField()
    strikes = serializers.IntegerField()
    cod_off_until = serializers.DateTimeField(allow_null=True)


class MyTierView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(operation_id="getMyTier", responses={200: MyTierSerializer})
    def get(self, request):
        user = request.user
        next_tier, to_next = tiers.next_step(user)
        return Response(
            MyTierSerializer(
                {
                    "tier": tiers.refresh_tier(user),
                    "counted_orders": tiers.counted_orders(user),
                    "next_tier": next_tier,
                    "orders_to_next": to_next,
                    "strikes": tiers.active_strikes(user).count(),
                    "cod_off_until": tiers.cod_off_until(user),
                }
            ).data
        )
