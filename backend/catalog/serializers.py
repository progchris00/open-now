from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import Area, Category, Product

MONEY = {"max_digits": 10, "decimal_places": 2}


class AreaSerializer(serializers.ModelSerializer):
    """A pilot area. Its center places a new shop until a map pin is set."""

    lat = serializers.FloatField(source="center.y", read_only=True)
    lng = serializers.FloatField(source="center.x", read_only=True)

    class Meta:
        model = Area
        fields = [
            "id",
            "name",
            "province",
            "paused",
            "pause_reason",
            "lat",
            "lng",
            "radius_km",
        ]


class BarangaySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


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
    landmark = serializers.SerializerMethodField()
    description = serializers.CharField(source="shop.description")
    photo_url = serializers.CharField(source="shop.photo_link")
    is_open = serializers.BooleanField()

    def get_landmark(self, value) -> str:
        # M6: no store to visit: the address is for the rider only.
        return value.shop.landmark if value.shop.has_storefront else ""

    can_order = serializers.BooleanField()
    opens = serializers.CharField(allow_null=True)
    closes = serializers.CharField(allow_null=True)
    notice = serializers.CharField()
    delivery_fee_estimate = serializers.DecimalField(**MONEY)
    # C6: with for_me=1, up to 8 shops are recommended (the list is the same).
    recommended = serializers.BooleanField()
    reason = serializers.CharField()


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
    # T2: the most of this item one order may have.
    max_per_order = serializers.IntegerField(
        min_value=1, max_value=999, required=False, allow_null=True
    )
    options = ProductOptionSerializer(many=True, required=False)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if isinstance(instance, Product):
            data["photo_url"] = instance.photo_link
        return data

    def validate(self, data):
        price = data.get("price", getattr(self.instance, "price", None))
        for option in data.get("options", []):
            if price is not None and price + option["price_change"] < 0:
                raise serializers.ValidationError(
                    {"options": "An option cannot make the price negative."}
                )
        return data


class WeekDaySerializer(serializers.Serializer):
    day = serializers.IntegerField()
    opens = serializers.TimeField(allow_null=True, format="%H:%M")
    closes = serializers.TimeField(allow_null=True, format="%H:%M")
    opens2 = serializers.TimeField(allow_null=True, format="%H:%M")
    closes2 = serializers.TimeField(allow_null=True, format="%H:%M")
    closed = serializers.BooleanField()


class ShopDetailSerializer(serializers.Serializer):
    """The public shop page."""

    # M7: the usual week and the planned closures in the next 30 days.
    week = serializers.SerializerMethodField()
    closures = serializers.SerializerMethodField()

    @extend_schema_field(WeekDaySerializer(many=True))
    def get_week(self, value) -> list:
        rows = {h.day: h for h in value["listed"].shop.hours.all()}
        return WeekDaySerializer(
            [
                rows.get(day)
                or {
                    "day": day,
                    "opens": None,
                    "closes": None,
                    "opens2": None,
                    "closes2": None,
                    "closed": True,
                }
                for day in range(7)
            ],
            many=True,
        ).data

    @extend_schema_field(serializers.ListField(child=serializers.DateField()))
    def get_closures(self, value) -> list:
        from datetime import timedelta

        from .hours import local_now
        from .models import DailyCheckIn

        today = local_now().date()
        return [
            str(day)
            for day in value["listed"]
            .shop.checkins.filter(
                date__gt=today,
                date__lte=today + timedelta(days=30),
                answer=DailyCheckIn.Answer.CLOSED,
            )
            .order_by("date")
            .values_list("date", flat=True)
        ]

    id = serializers.IntegerField(source="listed.shop.pk")
    name = serializers.CharField(source="listed.shop.name")
    category = serializers.CharField(source="listed.shop.category.slug")
    category_kind = serializers.CharField(source="listed.shop.category.kind")
    area = serializers.IntegerField(source="listed.shop.area_id")
    barangay = serializers.CharField(source="listed.shop.barangay")
    street = serializers.SerializerMethodField()
    landmark = serializers.SerializerMethodField()

    def get_street(self, value) -> str:
        # M6: a shop with no store to visit shows its address only to riders.
        shop = value["listed"].shop
        return shop.street if shop.has_storefront else ""

    def get_landmark(self, value) -> str:
        shop = value["listed"].shop
        return shop.landmark if shop.has_storefront else ""

    description = serializers.CharField(source="listed.shop.description")
    photo_url = serializers.CharField(source="listed.shop.photo_link")
    is_open = serializers.BooleanField(source="listed.is_open")
    can_order = serializers.BooleanField(source="listed.can_order")
    opens = serializers.CharField(source="listed.opens", allow_null=True)
    closes = serializers.CharField(source="listed.closes", allow_null=True)
    notice = serializers.CharField(source="listed.notice")
    delivery_fee_estimate = serializers.DecimalField(
        source="listed.delivery_fee_estimate", **MONEY
    )
    products = ProductSerializer(many=True)


class SearchQuerySerializer(serializers.Serializer):
    area = serializers.IntegerField(min_value=1)
    q = serializers.CharField(
        max_length=80, required=False, allow_blank=True, default=""
    )
    category = serializers.SlugField(required=False, allow_blank=True, default="")


class FoundProductSerializer(serializers.Serializer):
    """A product search result. Public: never the owner or ID photo."""

    id = serializers.IntegerField(source="product.pk")
    name = serializers.CharField(source="product.name")
    price = serializers.DecimalField(source="product.price", **MONEY)
    shop_id = serializers.IntegerField(source="product.shop_id")
    shop_name = serializers.CharField(source="product.shop.name")
    photo_url = serializers.CharField(source="product.photo_link")
    can_order = serializers.BooleanField()


class SearchResultsSerializer(serializers.Serializer):
    shops = ListedShopSerializer(many=True)
    products = FoundProductSerializer(many=True)


class PhotoUploadSerializer(serializers.Serializer):
    """A product or shop photo (M3): JPEG, PNG or WebP."""

    photo = serializers.FileField()


class PhotoErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()
