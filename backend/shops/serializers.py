from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from catalog.models import Area, Category, Shop
from places.fields import PlaceField, with_place
from settings_store.cache import get_setting

from .services import ShopDetails


class ShopSignUpSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    category = serializers.SlugRelatedField(
        slug_field="slug", queryset=Category.objects.all()
    )
    # A3: optional; the area is decided by the pin (and checked against this).
    area = serializers.PrimaryKeyRelatedField(
        queryset=Area.objects.filter(active=True), required=False
    )
    barangay = serializers.CharField(max_length=120, required=False)
    # UI15-3: the PSGC barangay; it fills the barangay text.
    place = PlaceField()
    street = serializers.CharField(max_length=200)
    landmark = serializers.CharField(max_length=200)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)

    def validate(self, attrs):
        return with_place(attrs)

    def details(self) -> ShopDetails:
        data = self.validated_data
        return ShopDetails(
            name=data["name"],
            category=data["category"],
            area=data.get("area"),
            barangay=data["barangay"],
            place=data.get("place"),
            street=data["street"],
            landmark=data["landmark"],
            latitude=data["lat"],
            longitude=data["lng"],
        )


class IdPhotoSerializer(serializers.Serializer):
    photo = serializers.FileField()


class MerchantShopSerializer(serializers.ModelSerializer):
    """The merchant's own shop. The ID photo itself is never returned."""

    category = serializers.CharField(source="category.slug")
    area = serializers.IntegerField(source="area_id")
    has_id_photo = serializers.SerializerMethodField()
    approval_target_days = serializers.SerializerMethodField()
    photo_url = serializers.CharField(source="photo_link", read_only=True)
    senior_pwd_percent = serializers.DecimalField(
        max_digits=5, decimal_places=2, read_only=True
    )
    senior_pwd_min_percent = serializers.SerializerMethodField()

    class Meta:
        model = Shop
        fields = [
            "id",
            "name",
            "category",
            "area",
            "barangay",
            "place",
            "street",
            "landmark",
            "description",
            "status",
            "uses_own_rider",
            "has_id_photo",
            "approval_target_days",
            "photo_url",
            "senior_pwd_percent",
            "senior_pwd_min_percent",
            "pending_name",
            "has_storefront",
            "latitude",
            "longitude",
            "status_reason",
        ]

    latitude = serializers.SerializerMethodField()
    # UI56: why the shop was disabled or paused.
    status_reason = serializers.SerializerMethodField()

    def get_status_reason(self, shop) -> str:
        if shop.status not in ("disabled", "paused"):
            return ""
        from .services import last_status_reason

        return last_status_reason(shop)

    longitude = serializers.SerializerMethodField()

    def get_latitude(self, shop) -> float:
        return shop.location.y

    def get_longitude(self, shop) -> float:
        return shop.location.x

    @extend_schema_field(serializers.DecimalField(max_digits=5, decimal_places=2))
    def get_senior_pwd_min_percent(self, shop) -> str:
        from .services import senior_pwd_floor

        return f"{senior_pwd_floor():.2f}"

    def get_has_id_photo(self, shop) -> bool:
        return bool(shop.id_photo)

    def get_approval_target_days(self, shop) -> int:
        return int(get_setting("approval_target_days"))


class ShopErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()


class DiscountPercentSerializer(serializers.Serializer):
    senior_pwd_percent = serializers.DecimalField(max_digits=5, decimal_places=2)
