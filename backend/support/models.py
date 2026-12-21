"""Customer problems, blocked numbers and service inquiries.

Complaint (S4-11, S4-12)   a problem with an order, or "I didn't place
                           this order"; admins resolve it.
BlockedNumber (S4-12)      a number that cannot order cash on delivery
                           until an admin unblocks it.
Inquiry (S2-18)            a question to a service business, answered by
                           call or SMS; no booking or payment in Phase 1.
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from catalog.models import Shop
from orders.models import Order


class Complaint(models.Model):
    class Type(models.TextChoices):
        WRONG_ITEM = "wrong_item", "Wrong item"
        MISSING_ITEM = "missing_item", "Missing item"
        LATE = "late", "Very late"
        RIDER = "rider", "Problem with the rider"
        NOT_MY_ORDER = "not_my_order", "I didn't place this order"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        RESOLVED = "resolved", "Resolved"

    order = models.ForeignKey(
        Order, on_delete=models.PROTECT, related_name="complaints"
    )
    reported_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="complaints",
    )
    reporter_mobile = models.CharField(max_length=13, blank=True, default="")
    type = models.CharField(max_length=15, choices=Type.choices)
    details = models.TextField(max_length=1000)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.OPEN
    )
    resolution = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    # UI23-1: when it was resolved (for the time-to-resolve tile).
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "pk"]

    def __str__(self) -> str:
        return f"Complaint {self.pk} on order {self.order_id}: {self.type}"


class BlockedNumber(models.Model):
    mobile = models.CharField(max_length=13, db_index=True)
    reason = models.CharField(max_length=300)
    blocked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]

    def __str__(self) -> str:
        return f"{self.mobile} ({'blocked' if self.active else 'unblocked'})"


class Inquiry(models.Model):
    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="inquiries")
    name = models.CharField(max_length=120)
    mobile = models.CharField(max_length=13)
    message = models.TextField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        verbose_name_plural = "inquiries"

    def __str__(self) -> str:
        return f"Inquiry to {self.shop} from {self.name}"
