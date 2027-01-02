"""T3: Balik Suki. Each shop decides whether to join and which of its
products can be redeemed. Points belong to one shop and one customer."""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models


class Program(models.Model):
    shop = models.OneToOneField(
        "catalog.Shop", on_delete=models.CASCADE, related_name="suki_program"
    )
    active = models.BooleanField(default=False)
    peso_per_point = models.DecimalField(
        max_digits=8, decimal_places=2, default=Decimal("10")
    )
    silver_multiplier = models.DecimalField(
        max_digits=3, decimal_places=2, default=Decimal("1")
    )
    gold_multiplier = models.DecimalField(
        max_digits=3, decimal_places=2, default=Decimal("1")
    )
    diamond_multiplier = models.DecimalField(
        max_digits=3, decimal_places=2, default=Decimal("1")
    )
    # When the shop left; customers may still redeem for suki_wind_down_days.
    left_at = models.DateTimeField(null=True, blank=True)


class Reward(models.Model):
    shop = models.ForeignKey(
        "catalog.Shop", on_delete=models.CASCADE, related_name="suki_rewards"
    )
    product = models.ForeignKey(
        "catalog.Product", on_delete=models.CASCADE, related_name="+"
    )
    points = models.PositiveIntegerField()
    stock = models.PositiveIntegerField(null=True, blank=True)
    per_month = models.PositiveIntegerField(null=True, blank=True)
    starts_on = models.DateField(null=True, blank=True)
    ends_on = models.DateField(null=True, blank=True)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["points", "pk"]


class ReadOnlyQuerySet(models.QuerySet):
    def update(self, **kwargs):
        raise PermissionError("Points entries are append-only.")

    def delete(self):
        raise PermissionError("Points entries are append-only.")


class PointsEntry(models.Model):
    """Append-only, like the cash records: the balance is the sum."""

    class Kind(models.TextChoices):
        EARN = "earn", "Earned"
        HOLD = "hold", "Held for an order"
        REDEEM = "redeem", "Redeemed"
        RELEASE = "release", "Released"
        REVERSE = "reverse", "Reversed (refund)"
        EXPIRE = "expire", "Expired"
        ADJUST = "adjust", "Adjusted"

    shop = models.ForeignKey("catalog.Shop", on_delete=models.PROTECT, related_name="+")
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="points"
    )
    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    kind = models.CharField(max_length=10, choices=Kind.choices)
    points = models.IntegerField()
    # Earned points are pending until then; other entries count at once.
    available_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    objects = ReadOnlyQuerySet.as_manager()

    class Meta:
        ordering = ["created_at", "pk"]

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise PermissionError("Points entries are append-only.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionError("Points entries are append-only.")
