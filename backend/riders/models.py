"""Riders (S3-07.1, S3-08.1).

A rider works in one pilot area. The license and selfie are private photos
only admins can open. An approved rider goes online with the cash on hand,
which decides which orders they can be offered: they pay the shop at pickup
from their own cash and never hold anyone else's (plan 8.2).
"""

from __future__ import annotations

from django.conf import settings
from django.contrib.gis.db.models import PointField
from django.db import models
from django.db.models import Q

from catalog.models import Area, private_storage

MONEY = {"max_digits": 10, "decimal_places": 2}


class Rider(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for approval"
        APPROVED = "approved", "Approved"
        PAUSED = "paused", "Paused"
        DISABLED = "disabled", "Disabled"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="rider"
    )
    area = models.ForeignKey(Area, on_delete=models.PROTECT, related_name="riders")
    # R0: the name customers and admins see.
    name = models.CharField(max_length=120, blank=True, default="")
    # UI15-2: the rider's home PSGC barangay (city and province follow from it)
    place = models.ForeignKey(
        "places.Barangay",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    license_photo = models.FileField(
        storage=private_storage, upload_to="rider-ids/%Y/%m/", blank=True
    )
    selfie = models.FileField(
        storage=private_storage, upload_to="rider-ids/%Y/%m/", blank=True
    )
    orientation_done_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    online = models.BooleanField(default=False)
    # UI10-4: a hold (pause) ends on its own at this time; empty = until restored.
    paused_until = models.DateTimeField(null=True, blank=True)
    cash_on_hand = models.DecimalField(**MONEY, default=0)
    location = PointField(srid=4326, geography=True, null=True, blank=True)
    # UI10-8: when the phone last shared it (kept only while online).
    location_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    # UI10-5: when the rider was first approved.
    approved_at = models.DateTimeField(null=True, blank=True)
    # UI78: an approved rider changed a document; back in review until approved.
    docs_changed_at = models.DateTimeField(null=True, blank=True)
    # UI87-5: the rider reviewed their sign-up and sent it to Openow.
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=Q(cash_on_hand__gte=0), name="riders_cash_not_negative"
            ),
            models.CheckConstraint(
                condition=Q(online=False) | Q(status="approved"),
                name="riders_only_approved_online",
            ),
        ]

    def save(self, *args, **kwargs):
        from .backfill import stamp_approval

        stamp_approval(self, kwargs)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"Rider {self.user}"


class Offer(models.Model):
    """One order offered to one rider (S3-09.1). Only one offer per order is
    pending at a time; accepting it assigns the rider under the order's lock.
    """

    class Result(models.TextChoices):
        PENDING = "pending", "Waiting for the rider"
        ACCEPTED = "accepted", "Accepted"
        DECLINED = "declined", "Declined"
        EXPIRED = "expired", "No answer in time"
        WITHDRAWN = "withdrawn", "Withdrawn (assigned by an admin)"

    order = models.ForeignKey(
        "orders.Order", on_delete=models.PROTECT, related_name="offers"
    )
    rider = models.ForeignKey(Rider, on_delete=models.PROTECT, related_name="offers")
    sent_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    answered_at = models.DateTimeField(null=True, blank=True)
    result = models.CharField(
        max_length=10, choices=Result.choices, default=Result.PENDING
    )

    class Meta:
        ordering = ["sent_at", "pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["order"],
                condition=Q(result="pending"),
                name="riders_one_pending_offer_per_order",
            ),
            models.UniqueConstraint(
                fields=["order"],
                condition=Q(result="accepted"),
                name="riders_one_accepted_offer_per_order",
            ),
        ]

    def __str__(self) -> str:
        return f"Offer of order {self.order_id} to {self.rider}: {self.result}"


class PickupPhoto(models.Model):
    """R2: the rider's photo of the order at pickup, kept privately. Collect
    and Delivered wait for it."""

    order = models.OneToOneField(
        "orders.Order", on_delete=models.PROTECT, related_name="pickup_photo"
    )
    rider = models.ForeignKey(Rider, on_delete=models.PROTECT, related_name="+")
    image = models.FileField(storage=private_storage, upload_to="pickup-photos/%Y/%m/")
    taken_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Pickup photo for order {self.order_id}"


class DeliveryPhoto(models.Model):
    """UI11-3: the rider's photo of the package at the door, kept privately.
    Delivered waits for it while the setting delivery_photo_required is on."""

    order = models.OneToOneField(
        "orders.Order", on_delete=models.PROTECT, related_name="delivery_photo"
    )
    rider = models.ForeignKey(Rider, on_delete=models.PROTECT, related_name="+")
    image = models.FileField(
        storage=private_storage, upload_to="delivery-photos/%Y/%m/"
    )
    taken_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Delivery photo for order {self.order_id}"
