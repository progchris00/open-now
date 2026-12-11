"""Monthly bills (S3-15.1) and their cash payments (S4-05.1).

A bill is fixed when it is made: the subscription and the service fees are
copied, so a later settings change never alters a bill. Payments are cash
handed to the area coordinator with a receipt; they are never edited.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import F, Q

from catalog.models import Shop

MONEY = {"max_digits": 10, "decimal_places": 2}


class MonthlyBill(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "Open"
        PAID = "paid", "Paid"

    shop = models.ForeignKey(Shop, on_delete=models.PROTECT, related_name="bills")
    month = models.DateField(help_text="The first day of the billed month.")
    subscription = models.DecimalField(**MONEY)
    delivered_orders = models.PositiveIntegerField()
    fees = models.DecimalField(**MONEY)
    total = models.DecimalField(**MONEY)
    due_date = models.DateField()
    status = models.CharField(max_length=4, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-month", "shop_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["shop", "month"], name="billing_one_bill_per_shop_month"
            ),
            models.CheckConstraint(
                condition=Q(total=F("subscription") + F("fees")),
                name="billing_total_is_the_sum",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.shop} {self.month:%Y-%m}: {self.total}"

    @property
    def paid(self) -> Decimal:
        return sum((p.amount for p in self.payments.all()), Decimal("0.00"))

    @property
    def balance(self) -> Decimal:
        return max(self.total - self.paid, Decimal("0.00"))


class BillPayment(models.Model):
    bill = models.ForeignKey(
        MonthlyBill, on_delete=models.PROTECT, related_name="payments"
    )
    amount = models.DecimalField(**MONEY)
    receipt_number = models.CharField(max_length=60)
    coordinator = models.CharField(max_length=120)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+"
    )
    paid_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["paid_at", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0), name="billing_payment_positive"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.receipt_number}: {self.amount}"
