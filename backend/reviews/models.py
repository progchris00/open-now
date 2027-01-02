"""C9: one review per delivered order.

Rider ratings are private: only admins and the rider's own average see them.
"""

from __future__ import annotations

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

RATING = [MinValueValidator(1), MaxValueValidator(5)]


class Review(models.Model):
    order = models.OneToOneField(
        "orders.Order", on_delete=models.CASCADE, related_name="review"
    )
    shop_rating = models.PositiveSmallIntegerField(validators=RATING)
    rider_rating = models.PositiveSmallIntegerField(
        validators=RATING, null=True, blank=True
    )
    comment = models.CharField(max_length=500, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    edited_at = models.DateTimeField(null=True, blank=True)
    hidden = models.BooleanField(default=False)
    hidden_reason = models.CharField(max_length=300, blank=True, default="")
    hidden_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )
    shop_reply = models.CharField(max_length=500, blank=True, default="")
    replied_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-pk"]

    def __str__(self) -> str:
        return f"Review of order {self.order_id}"


class ItemReview(models.Model):
    """V1: a rating for one item the customer really ordered."""

    review = models.ForeignKey(Review, on_delete=models.CASCADE, related_name="items")
    order_item = models.OneToOneField(
        "orders.OrderItem", on_delete=models.CASCADE, related_name="item_review"
    )
    product = models.ForeignKey(
        "catalog.Product", on_delete=models.CASCADE, related_name="item_reviews"
    )
    rating = models.PositiveSmallIntegerField(validators=RATING)
    comment = models.CharField(max_length=300, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
