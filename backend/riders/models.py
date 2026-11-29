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
    cash_on_hand = models.DecimalField(**MONEY, default=0)
    location = PointField(srid=4326, geography=True, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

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

    def __str__(self) -> str:
        return f"Rider {self.user}"
