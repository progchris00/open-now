from rest_framework import serializers

from .models import Area, Category


class AreaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Area
        fields = ["id", "name", "province", "paused", "pause_reason"]


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "slug", "name", "kind"]


class ListedShopSerializer(serializers.Serializer):
    """A shop card on the home page. Public: never the owner or ID photo."""

    id = serializers.IntegerField(source="shop.pk")
    name = serializers.CharField(source="shop.name")
    category = serializers.CharField(source="shop.category.slug")
    barangay = serializers.CharField(source="shop.barangay")
    landmark = serializers.CharField(source="shop.landmark")
    description = serializers.CharField(source="shop.description")
    is_open = serializers.BooleanField()
    can_order = serializers.BooleanField()
    opens = serializers.CharField(allow_null=True)
    closes = serializers.CharField(allow_null=True)
    delivery_fee_estimate = serializers.DecimalField(max_digits=10, decimal_places=2)


class AreaShopsSerializer(serializers.Serializer):
    area = AreaSerializer()
    shops = ListedShopSerializer(many=True)


class AreaQuerySerializer(serializers.Serializer):
    area = serializers.IntegerField(min_value=1)
