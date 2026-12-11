"""The catalog customers browse: pilot areas, categories, shops and their hours.

Area (S1-09.1)   a pilot town, with its own pause switch for typhoons.
Category         what a shop sells; service businesses take inquiries only.
Shop             a business in one area. Only approved shops are listed.
StoreHours       the usual opening hours, one row per weekday (0 = Monday).
Product (S2-04)  what a shop sells, with its options.

The owner's number and the ID photo stay on the account and the private
sign-up record; nothing here is private except Shop.owner, which the public
API never returns.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.contrib.gis.db.models import PointField
from django.contrib.postgres.indexes import GinIndex
from django.core.files.storage import storages
from django.db import models
from django.db.models import Q


def private_storage():
    """Private files (ID photos): never served by a public URL."""
    return storages["private"]


class Area(models.Model):
    name = models.CharField(max_length=120, unique=True)
    province = models.CharField(max_length=120)
    # UI15-2: the PSGC province and the cities/municipalities this area covers.
    province_place = models.ForeignKey(
        "places.Province",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    cities = models.ManyToManyField("places.City", blank=True, related_name="areas")
    center = PointField(srid=4326, geography=True)
    # A3: Openow works within this many km of the center. Areas never
    # overlap, so a map point belongs to at most one area.
    radius_km = models.DecimalField(max_digits=6, decimal_places=2, default=10)
    # A4: this area's delivery fee; empty uses the global settings.
    delivery_base_fee = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True
    )
    delivery_per_km = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True
    )
    delivery_min_fee = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True
    )
    coordinator = models.CharField(max_length=120, blank=True, default="")
    active = models.BooleanField(default=True)
    paused = models.BooleanField(default=False)
    pause_reason = models.CharField(max_length=300, blank=True, default="")

    class Meta:
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class Category(models.Model):
    class Kind(models.TextChoices):
        DELIVERY = "delivery", "Delivery"
        SERVICE = "service", "Service (inquiries only)"

    slug = models.SlugField(max_length=60, unique=True)
    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.DELIVERY)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["position", "name"]
        verbose_name_plural = "categories"

    def __str__(self) -> str:
        return self.name


class Shop(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for approval"
        APPROVED = "approved", "Approved"
        PAUSED = "paused", "Paused"
        DISABLED = "disabled", "Disabled"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="owned_shops"
    )
    name = models.CharField(max_length=120)
    category = models.ForeignKey(
        Category, on_delete=models.PROTECT, related_name="shops"
    )
    area = models.ForeignKey(Area, on_delete=models.PROTECT, related_name="shops")
    barangay = models.CharField(max_length=120)
    # UI15-2: the PSGC barangay (city and province follow from it); the text
    # above stays for display and for rows not matched yet.
    place = models.ForeignKey(
        "places.Barangay",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    street = models.CharField(max_length=200, blank=True, default="")
    landmark = models.CharField(max_length=200, blank=True, default="")
    location = PointField(srid=4326, geography=True)
    description = models.CharField(max_length=500, blank=True, default="")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    uses_own_rider = models.BooleanField(default=False)
    # T2: the shop's own stricter rules (never above the admin's limits).
    max_cod_total = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    online_required_above = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True
    )
    # The owner's valid ID (S2-03.1). Private; only admins may open it.
    # M4: this shop's Senior/PWD discount on eligible items, in percent;
    # never below senior_pwd_discount_min_percent (checked when set).
    senior_pwd_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("20")
    )
    # M3: the cover photo customers see (public media, unlike the ID photo).
    photo = models.ImageField(upload_to="shop-photos/%Y/%m/", blank=True)
    id_photo = models.FileField(
        storage=private_storage, upload_to="shop-ids/%Y/%m/", blank=True
    )
    # M6: a new name for an approved shop waits here for an admin.
    pending_name = models.CharField(max_length=120, blank=True, default="")
    # M6: False = no store to visit; the address is shown only to the rider.
    has_storefront = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # UI10-5: when the shop was first approved.
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["name", "pk"]
        indexes = [
            GinIndex(
                name="shop_name_trgm", fields=["name"], opclasses=["gin_trgm_ops"]
            ),
        ]

    @property
    def photo_link(self) -> str:
        """The public photo address (M3): the uploaded photo, else none."""
        return self.photo.url if self.photo else ""

    def save(self, *args, **kwargs):
        from riders.backfill import stamp_approval

        stamp_approval(self, kwargs)
        new = self._state.adding
        super().save(*args, **kwargs)
        if new:
            # A6: the owner is the shop's first member.
            ShopMember.objects.get_or_create(
                shop=self, user=self.owner, defaults={"role": ShopMember.Role.OWNER}
            )

    def __str__(self) -> str:
        return self.name


class ShopMember(models.Model):
    """A6: someone who works at a shop. Owners come with the shop; admins add
    managers and staff. A person belongs to one shop at a time."""

    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        MANAGER = "manager", "Manager"
        STAFF = "staff", "Staff"

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="shop_roles"
    )
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STAFF)
    active = models.BooleanField(default=True)
    added_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "user"], name="catalog_member_once"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user} {self.role} at {self.shop}"


class ShopDocument(models.Model):
    """M6: a document the shop sends for review (private file)."""

    class Kind(models.TextChoices):
        OWNER_ID = "owner_id", "Owner's government ID"
        BUSINESS_PERMIT = "business_permit", "Business permit"
        DTI = "dti", "DTI registration"
        BARANGAY_CLEARANCE = "barangay_clearance", "Barangay clearance"

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    BUSINESS = (Kind.BUSINESS_PERMIT, Kind.DTI, Kind.BARANGAY_CLEARANCE)

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    file = models.FileField(storage=private_storage, upload_to="shop-docs/%Y/%m/")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    reason = models.CharField(max_length=300, blank=True, default="")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    expires_on = models.DateField(null=True, blank=True)
    # Reminder days already sent for this document, e.g. "30,7".
    reminded = models.CharField(max_length=50, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]

    def __str__(self) -> str:
        return f"{self.kind} of {self.shop} ({self.status})"


class CustomerPreference(models.Model):
    """C6: the welcome survey answers, stored as codes. No sensitive
    questions (religion, health, diet) and no free text (RA 10173)."""

    class OrderFor(models.TextChoices):
        ME = "me", "Just me"
        FAMILY = "family", "Family"
        GROUP = "group", "Office or group"

    class Budget(models.TextChoices):
        UNDER_200 = "under_200", "Under ₱200"
        MID = "200_500", "₱200–500"
        OVER_500 = "over_500", "Over ₱500"

    TIMES = ("breakfast", "lunch", "merienda", "dinner", "late_night")

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="preference"
    )
    categories = models.JSONField(default=list, blank=True)
    order_for = models.CharField(
        max_length=10, choices=OrderFor.choices, blank=True, default=""
    )
    times = models.JSONField(default=list, blank=True)
    budget = models.CharField(
        max_length=10, choices=Budget.choices, blank=True, default=""
    )
    answered_at = models.DateTimeField(null=True, blank=True)
    skipped = models.PositiveSmallIntegerField(default=0)

    def __str__(self) -> str:
        return f"Preferences of {self.user}"


class StoreHours(models.Model):
    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="hours")
    day = models.PositiveSmallIntegerField()  # 0 = Monday ... 6 = Sunday
    opens = models.TimeField(null=True, blank=True)
    closes = models.TimeField(null=True, blank=True)
    # M7: an optional second range the same day (split hours, e.g. a break
    # between 10:00 and 16:00). Starts after the first ends; only this last
    # range may run past midnight.
    opens2 = models.TimeField(null=True, blank=True)
    closes2 = models.TimeField(null=True, blank=True)
    closed = models.BooleanField(default=False)

    class Meta:
        ordering = ["shop", "day"]
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "day"], name="catalog_hours_one_per_day"
            ),
            models.CheckConstraint(
                condition=Q(day__lte=6), name="catalog_hours_day_0_to_6"
            ),
            models.CheckConstraint(
                condition=Q(closed=True)
                | (Q(opens__isnull=False) & Q(closes__isnull=False)),
                name="catalog_hours_open_day_has_times",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.shop} day {self.day}"


MONEY = {"max_digits": 10, "decimal_places": 2}


class Product(models.Model):
    """Something a shop sells (S2-04.1).

    available=False shows it as sold out today; archived hides it for good
    while keeping it for the orders that already have it.
    """

    shop = models.ForeignKey(Shop, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=200)
    price = models.DecimalField(**MONEY)
    # T2: the most of this item one order may have (None = no limit).
    max_per_order = models.PositiveIntegerField(null=True, blank=True)
    section = models.CharField(max_length=80, blank=True, default="")
    description = models.CharField(max_length=500, blank=True, default="")
    photo_url = models.URLField(max_length=500, blank=True, default="")
    # M3: the uploaded photo (public media); photo_link prefers it.
    photo = models.ImageField(upload_to="product-photos/%Y/%m/", blank=True)
    available = models.BooleanField(default=True)
    archived = models.BooleanField(default=False)
    # Counts toward the Senior/PWD discount (S2-13); the shop marks it.
    discount_eligible = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "section", "name", "pk"]
        indexes = [
            GinIndex(
                name="product_name_trgm", fields=["name"], opclasses=["gin_trgm_ops"]
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(price__gte=0), name="catalog_product_price_not_negative"
            ),
        ]

    @property
    def photo_link(self) -> str:
        """The public photo address (M3): the uploaded photo, else photo_url."""
        return self.photo.url if self.photo else self.photo_url

    def __str__(self) -> str:
        return self.name


class ProductOption(models.Model):
    """A choice on a product, such as extra rice (+20) or a small size (-50)."""

    product = models.ForeignKey(
        Product, on_delete=models.CASCADE, related_name="options"
    )
    name = models.CharField(max_length=120)
    price_change = models.DecimalField(**MONEY, default=0)

    class Meta:
        ordering = ["pk"]

    def __str__(self) -> str:
        return f"{self.product}: {self.name}"


class DailyCheckIn(models.Model):
    """The shop's answer to "Are you open today?" for one date (S2-06.1).

    The private reason is for Openow only; customers see the message.
    """

    class Answer(models.TextChoices):
        USUAL = "usual", "Yes, usual hours"
        DIFFERENT = "different", "Open, different hours"
        CLOSED = "closed", "Closed today"

    class Reason(models.TextChoices):
        HOLIDAY = "holiday", "Holiday"
        PERSONAL = "personal", "Personal"
        SICK = "sick", "Sick"
        NO_STOCK = "no_stock", "No stock"
        REPAIRS = "repairs", "Repairs"
        OTHER = "other", "Other"

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="checkins")
    date = models.DateField()
    answer = models.CharField(max_length=10, choices=Answer.choices)
    opens = models.TimeField(null=True, blank=True)
    closes = models.TimeField(null=True, blank=True)
    private_reason = models.CharField(
        max_length=10, choices=Reason.choices, blank=True, default=""
    )
    customer_message = models.CharField(max_length=200, blank=True, default="")
    answered_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date"]
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "date"], name="catalog_checkin_one_per_day"
            ),
            models.CheckConstraint(
                condition=~Q(answer="different")
                | (Q(opens__isnull=False) & Q(closes__isnull=False)),
                name="catalog_checkin_different_has_times",
            ),
            models.CheckConstraint(
                condition=~Q(answer="closed") | ~Q(private_reason=""),
                name="catalog_checkin_closed_has_reason",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.shop} {self.date}: {self.answer}"


class PaymentQr(models.Model):
    """P1: the shop's own GCash/Maya/bank QR. Customers pay the shop directly;
    Openow never holds the money. A new QR is shown only after an admin
    approves it; the old approved one stays live until then."""

    class Provider(models.TextChoices):
        GCASH = "gcash", "GCash"
        MAYA = "maya", "Maya"
        BANK = "bank", "Bank"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for approval"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        REPLACED = "replaced", "Replaced"

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="payment_qrs")
    provider = models.CharField(max_length=10, choices=Provider.choices)
    account_name = models.CharField(max_length=120)
    number_last4 = models.CharField(max_length=4, blank=True, default="")
    image = models.FileField(storage=private_storage, upload_to="payment-qrs/%Y/%m/")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    reason = models.CharField(max_length=300, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]

    def __str__(self) -> str:
        return f"{self.get_provider_display()} QR of {self.shop}"


class ShopPoke(models.Model):
    """UI15-5: an admin reminded a shop to answer today's check-in. Answering
    the check-in marks the day's pokes answered."""

    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="pokes")
    by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    answered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
