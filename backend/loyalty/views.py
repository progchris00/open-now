"""T3: Balik Suki endpoints for the shop and the customer."""

from __future__ import annotations

from decimal import Decimal

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsMerchant
from audit.log import record
from catalog.models import Shop
from catalog.services import merchant_shop
from settings_store.cache import get_setting

from . import services
from .models import Program, Reward


def _owner_or_manager(request) -> Shop | None:
    shop = merchant_shop(request.user)
    if shop is None:
        return None
    member = shop.members.filter(user=request.user, active=True).first()
    if shop.owner_id == request.user.pk or (member and member.role == "manager"):
        return shop
    return None


class ProgramSerializer(serializers.ModelSerializer):
    class Meta:
        model = Program
        fields = [
            "active",
            "peso_per_point",
            "silver_multiplier",
            "gold_multiplier",
            "diamond_multiplier",
            "left_at",
        ]
        read_only_fields = ["left_at"]

    def validate_peso_per_point(self, value):
        least = Decimal(str(get_setting("suki_min_peso_per_point")))
        if value < least:
            raise serializers.ValidationError(f"At least ₱{least} per point.")
        return value

    def validate(self, data):
        most = Decimal(str(get_setting("suki_max_multiplier")))
        for key in ("silver_multiplier", "gold_multiplier", "diamond_multiplier"):
            value = data.get(key)
            if value is not None and not Decimal("1") <= value <= most:
                raise serializers.ValidationError({key: f"Between 1x and {most}x."})
        return data


class RewardSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = Reward
        fields = [
            "id",
            "product",
            "product_name",
            "points",
            "stock",
            "per_month",
            "starts_on",
            "ends_on",
            "active",
        ]


class StatsSerializer(serializers.Serializer):
    members = serializers.IntegerField()
    given = serializers.IntegerField()
    redeemed = serializers.IntegerField()


class ProgramView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getSukiProgram", responses={200: ProgramSerializer})
    def get(self, request):
        shop = merchant_shop(request.user)
        program = Program.objects.filter(shop=shop).first() or Program(shop=shop)
        return Response(ProgramSerializer(program).data)

    @extend_schema(
        operation_id="setSukiProgram",
        request=ProgramSerializer,
        responses={200: ProgramSerializer},
    )
    def put(self, request):
        from django.utils import timezone

        shop = _owner_or_manager(request)
        if shop is None:
            return Response(status=status.HTTP_403_FORBIDDEN)
        program = Program.objects.filter(shop=shop).first() or Program(shop=shop)
        was_active = program.pk is not None and program.active
        body = ProgramSerializer(program, data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        program = body.save()
        if was_active and not program.active:
            program.left_at = timezone.now()
        elif program.active:
            program.left_at = None
        program.save()
        record(
            who=request.user, what="suki.program", target=program, after=request.data
        )
        return Response(ProgramSerializer(program).data)


class RewardsView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="listSukiRewards", responses={200: RewardSerializer(many=True)}
    )
    def get(self, request):
        rows = Reward.objects.filter(shop=merchant_shop(request.user)).select_related(
            "product"
        )
        return Response(RewardSerializer(rows, many=True).data)

    @extend_schema(
        operation_id="addSukiReward",
        request=RewardSerializer,
        responses={201: RewardSerializer},
    )
    def post(self, request):
        shop = _owner_or_manager(request)
        if shop is None:
            return Response(status=status.HTTP_403_FORBIDDEN)
        body = RewardSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        product = body.validated_data["product"]
        if product.shop_id != shop.pk:
            return Response(
                {"product": ["Choose one of your products."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        reward = body.save(shop=shop)
        return Response(RewardSerializer(reward).data, status=status.HTTP_201_CREATED)


class RewardView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(
        operation_id="updateSukiReward",
        request=RewardSerializer,
        responses={200: RewardSerializer},
    )
    def patch(self, request, id: int):
        shop = _owner_or_manager(request)
        if shop is None:
            return Response(status=status.HTTP_403_FORBIDDEN)
        reward = get_object_or_404(Reward, pk=id, shop=shop)
        body = RewardSerializer(reward, data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        return Response(RewardSerializer(body.save()).data)


class StatsView(APIView):
    permission_classes = [IsMerchant]

    @extend_schema(operation_id="getSukiStats", responses={200: StatsSerializer})
    def get(self, request):
        return Response(services.shop_stats(merchant_shop(request.user)))


class ShopSukiSerializer(serializers.Serializer):
    running = serializers.BooleanField()
    peso_per_point = serializers.DecimalField(
        max_digits=8, decimal_places=2, allow_null=True
    )
    available = serializers.IntegerField()
    pending = serializers.IntegerField()
    rewards = RewardSerializer(many=True)


class ShopSukiView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(operation_id="getShopSuki", responses={200: ShopSukiSerializer})
    def get(self, request, id: int):
        shop = get_object_or_404(Shop, pk=id)
        program = Program.objects.filter(shop=shop).first()
        running = services.redeemable(program)
        points = (
            services.balance(shop, request.user)
            if request.user.is_authenticated
            else {"available": 0, "pending": 0}
        )
        rewards = (
            Reward.objects.filter(
                shop=shop, active=True, product__archived=False, product__available=True
            ).select_related("product")
            if running
            else Reward.objects.none()
        )
        return Response(
            ShopSukiSerializer(
                {
                    "running": running,
                    "peso_per_point": program.peso_per_point if program else None,
                    **points,
                    "rewards": rewards,
                }
            ).data
        )


class MyPointsSerializer(serializers.Serializer):
    shop_id = serializers.IntegerField()
    shop_name = serializers.CharField()
    available = serializers.IntegerField()
    pending = serializers.IntegerField()


class MyPointsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        operation_id="getMyPoints", responses={200: MyPointsSerializer(many=True)}
    )
    def get(self, request):
        return Response(services.customers_points(request.user))
