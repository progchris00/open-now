"""L1: text chat between a customer and a shop (before ordering or about an
order). (Rider and customer: RiderMessage, UI44-2.)"""

from __future__ import annotations

from django.conf import settings
from django.db import models


class Conversation(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CLOSED = "closed", "Closed"

    shop = models.ForeignKey(
        "catalog.Shop", on_delete=models.CASCADE, related_name="conversations"
    )
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="conversations"
    )
    order = models.OneToOneField(
        "orders.Order",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="conversation",
    )
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.OPEN
    )
    last_message_at = models.DateTimeField(null=True, blank=True)
    reported_at = models.DateTimeField(null=True, blank=True)
    report_reason = models.CharField(max_length=300, blank=True, default="")
    last_sms_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-last_message_at", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "customer"],
                condition=models.Q(order__isnull=True),
                name="chat_one_general_conversation",
            )
        ]

    def __str__(self) -> str:
        return f"Chat {self.pk}: {self.customer} and {self.shop}"


class Message(models.Model):
    class Side(models.TextChoices):
        CUSTOMER = "customer", "Customer"
        SHOP = "shop", "Shop"
        SYSTEM = "system", "System"

    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    side = models.CharField(max_length=10, choices=Side.choices)
    body = models.CharField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["pk"]


class ChatBlock(models.Model):
    """The shop blocked this customer from messaging it."""

    shop = models.ForeignKey("catalog.Shop", on_delete=models.CASCADE, related_name="+")
    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+"
    )
    reason = models.CharField(max_length=300)
    blocked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["shop", "customer"], name="chat_block_once")
        ]


class RiderMessage(models.Model):
    """UI44-2: the rider and the customer about one order (text only)."""

    class Side(models.TextChoices):
        RIDER = "rider", "Rider"
        CUSTOMER = "customer", "Customer"

    order = models.ForeignKey(
        "orders.Order", on_delete=models.CASCADE, related_name="rider_messages"
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    side = models.CharField(max_length=10, choices=Side.choices)
    body = models.CharField(max_length=500)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["pk"]
        indexes = [models.Index(fields=["order", "side", "read_at"])]
