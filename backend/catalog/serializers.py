from rest_framework import serializers

from .models import Area, Category, Shop

MONEY = {"max_digits": 10, "decimal_places": 2}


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
    delivery_fee_estimate = serializers.DecimalField(**MONEY)


class AreaShopsSerializer(serializers.Serializer):
    area = AreaSerializer()
    shops = ListedShopSerializer(many=True)


class AreaQuerySerializer(serializers.Serializer):
    area = serializers.IntegerField(min_value=1)


class ProductOptionSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(max_length=120)
    price_change = serializers.DecimalField(**MONEY)


class ProductSerializer(serializers.Serializer):
    """A product with its options, for the shop page and the merchant."""

    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(max_length=200)
    price = serializers.DecimalField(**MONEY, min_value=0)
    section = serializers.CharField(max_length=80, required=False, allow_blank=True)
    description = serializers.CharField(
        max_length=500, required=False, allow_blank=True
    )
    photo_url = serializers.URLField(max_length=500, required=False, allow_blank=True)
    available = serializers.BooleanField(required=False)
    discount_eligible = serializers.BooleanField(required=False)
    options = ProductOptionSerializer(many=True, required=False)

    def validate(self, data):
        price = data.get("price", getattr(self.instance, "price", None))
        for option in data.get("options", []):
            if price is not None and price + option["price_change"] < 0:
                raise serializers.ValidationError(
                    {"options": "An option cannot make the price negative."}
                )
        return data


class ShopDetailSerializer(serializers.Serializer):
    """The public shop page."""

    id = serializers.IntegerField(source="listed.shop.pk")
    name = serializers.CharField(source="listed.shop.name")
    category = serializers.CharField(source="listed.shop.category.slug")
    category_kind = serializers.CharField(source="listed.shop.category.kind")
    area = serializers.IntegerField(source="listed.shop.area_id")
    barangay = serializers.CharField(source="listed.shop.barangay")
    street = serializers.CharField(source="listed.shop.street")
    landmark = serializers.CharField(source="listed.shop.landmark")
    description = serializers.CharField(source="listed.shop.description")
    is_open = serializers.BooleanField(source="listed.is_open")
    can_order = serializers.BooleanField(source="listed.can_order")
    opens = serializers.CharField(source="listed.opens", allow_null=True)
    closes = serializers.CharField(source="listed.closes", allow_null=True)
    delivery_fee_estimate = serializers.DecimalField(
        source="listed.delivery_fee_estimate", **MONEY
    )
    products = ProductSerializer(many=True)


class MerchantShopSerializer(serializers.ModelSerializer):
    """The merchant's own shop."""

    category = serializers.CharField(source="category.slug")
    area = serializers.IntegerField(source="area_id")

    class Meta:
        model = Shop
        fields = [
            "id",
            "name",
            "category",
            "area",
            "barangay",
            "street",
            "landmark",
            "description",
            "status",
            "uses_own_rider",
        ]
