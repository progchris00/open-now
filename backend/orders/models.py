"""Orders (S2-12.1).

An order is a promise of cash between the customer, the shop and the rider,
so the money on it is fixed when it is placed and the database itself refuses
numbers that don't add up:

    total  = items_total + delivery_fee + service_fee - discount
    change = bill - total,   bill >= total

Prices, the delivery fee and the service fee are copied onto the order, so a
later price or settings change never alters an order already placed.
"""

from __future__ import annotations

from decimal import Decimal

from django.conf import settings
from django.contrib.gis.db.models import PointField
from django.db import connection, models
from django.db.models import F, Q

MONEY = {"max_digits": 10, "decimal_places": 2}

# The largest amount a money column can hold: 99,999,999.99 for MONEY above.
MAX_PESOS = Decimal(10) ** (MONEY["max_digits"] - MONEY["decimal_places"]) - (
    Decimal(1).scaleb(-MONEY["decimal_places"])
)
# The largest OrderItem.quantity the database stores (2,147,483,647 on PostgreSQL).
MAX_QUANTITY = connection.ops.integer_field_range("PositiveIntegerField")[1]
IDEMPOTENCY_KEY_MAX_LENGTH = 100
REJECT_REASON_MAX_LENGTH = 500


def _private_storage():
    from django.core.files.storage import storages

    return storages["private"]


class Order(models.Model):
    class Status(models.TextChoices):
        NEW = "new", "New"
        ACCEPTED = "accepted", "Accepted"
        PREPARING = "preparing", "Preparing"
        READY = "ready", "Ready"
        WITH_RIDER = "with_rider", "With rider"
        DELIVERED = "delivered", "Delivered"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"
        FAILED = "failed", "Failed delivery"
        NOT_COLLECTED = "not_collected", "Payment not collected"

    class PaymentMethod(models.TextChoices):
        CASH_ON_DELIVERY = "cod", "Cash on delivery"
        # P1: paid straight to the shop's own QR; Openow never holds money.
        ONLINE = "online", "Online payment"

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "Unpaid"
        AWAITING = "awaiting_confirmation", "Awaiting the shop's check"
        PAID = "paid", "Paid"
        DISPUTED = "disputed", "Shop says not received"
        REFUND_DUE = "refund_due", "Refund due"
        REFUNDED = "refunded", "Refunded"

    customer = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="orders"
    )
    shop = models.ForeignKey(
        "catalog.Shop", on_delete=models.PROTECT, related_name="orders"
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NEW)
    payment_method = models.CharField(
        max_length=10,
        choices=PaymentMethod.choices,
        default=PaymentMethod.CASH_ON_DELIVERY,
    )

    # P1: online payment to the shop's QR.
    payment_status = models.CharField(
        max_length=25, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID
    )
    online_amount = models.DecimalField(**MONEY, default=0)
    # T3: a Balik Suki reward redeemed with this order (free, no discount,
    # earns no points).
    reward = models.ForeignKey(
        "loyalty.Reward",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
    )
    payment_provider = models.CharField(max_length=10, blank=True, default="")
    payment_reference = models.CharField(max_length=60, blank=True, default="")
    payment_proof = models.FileField(
        storage=_private_storage, upload_to="payment-proofs/%Y/%m/", blank=True
    )
    payment_due_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    refund_due_at = models.DateTimeField(null=True, blank=True)
    refund_reference = models.CharField(max_length=60, blank=True, default="")

    items_total = models.DecimalField(**MONEY)
    delivery_fee = models.DecimalField(**MONEY)
    service_fee = models.DecimalField(**MONEY)
    discount = models.DecimalField(**MONEY, default=0)
    # C5: the distance the delivery fee was worked out from.
    delivery_km = models.DecimalField(
        max_digits=7, decimal_places=3, null=True, blank=True
    )
    # M4: the shop's Senior/PWD percent when the order was placed; item
    # changes and receipts use it.
    discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True
    )
    total = models.DecimalField(**MONEY)
    bill = models.DecimalField(**MONEY)
    change = models.DecimalField(**MONEY)
    pin = PointField(srid=4326, geography=True, null=True, blank=True)
    senior_pwd = models.BooleanField(default=False)
    # The rider who took the order (S3-09); set once, under the order's lock.
    rider = models.ForeignKey(
        "riders.Rider",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="orders",
    )
    # No rider accepted after offer_max_tries: an admin assigns one (S3-10).
    needs_dispatch = models.BooleanField(default=False)
    # A cash problem the shop reported at pickup, for the admins (S3-12.1).
    cash_issue = models.CharField(max_length=300, blank=True, default="")
    # A failed delivery is over once the shop takes the items back (S4-04).
    returned_at = models.DateTimeField(null=True, blank=True)
    # Over the customer's limit: the shop calls before accepting (S2-14).
    needs_shop_call = models.BooleanField(default=False)
    # Unusual orders wait for the customer to confirm (S3-02).
    unusual = models.BooleanField(default=False)
    confirmed_at = models.DateTimeField(null=True, blank=True)
    # C8: the Senior/PWD ID this order's discount was claimed with.
    discount_id_used = models.ForeignKey(
        "accounts.DiscountId",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="orders",
    )
    # C3: the SMS code that confirms the order (only its HMAC is kept).
    confirm_code_hash = models.CharField(max_length=64, blank=True, default="")
    confirm_code_sent_at = models.DateTimeField(null=True, blank=True)
    confirm_attempts = models.PositiveSmallIntegerField(default=0)

    # Delivery details (S2-11). The number is the account's verified one.
    customer_name = models.CharField(max_length=120, blank=True, default="")
    customer_mobile = models.CharField(max_length=13, blank=True, default="")
    barangay = models.CharField(max_length=120, blank=True, default="")
    street = models.CharField(max_length=200, blank=True, default="")
    landmark = models.CharField(max_length=200, blank=True, default="")
    delivery_note = models.CharField(max_length=300, blank=True, default="")
    # UI15-2: the PSGC barangay (city and province follow from it); the text
    # above stays for display and for rows not matched yet.
    place = models.ForeignKey(
        "places.Barangay",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    idempotency_key = models.CharField(max_length=IDEMPOTENCY_KEY_MAX_LENGTH)
    request_fingerprint = models.CharField(max_length=64)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-pk"]
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "idempotency_key"],
                name="orders_order_one_order_per_key",
            ),
            models.CheckConstraint(
                condition=Q(payment_method__in=["cod", "online"]),
                name="orders_order_cod_or_online",
            ),
            # P1: a payment reference is used once per shop and provider.
            models.UniqueConstraint(
                fields=["shop", "payment_provider", "payment_reference"],
                condition=~Q(payment_reference=""),
                name="orders_order_reference_once_per_shop",
            ),
            models.CheckConstraint(
                condition=Q(items_total__gte=0)
                & Q(delivery_fee__gte=0)
                & Q(service_fee__gte=0)
                & Q(discount__gte=0)
                & Q(total__gte=0),
                name="orders_order_amounts_not_negative",
            ),
            models.CheckConstraint(
                condition=Q(
                    total=F("items_total")
                    + F("delivery_fee")
                    + F("service_fee")
                    - F("discount")
                ),
                name="orders_order_total_is_the_sum",
            ),
            models.CheckConstraint(
                condition=Q(bill__gte=F("total")),
                name="orders_order_bill_covers_total",
            ),
            models.CheckConstraint(
                condition=Q(change=F("bill") - F("total")),
                name="orders_order_change_is_bill_minus_total",
            ),
        ]

    def __str__(self) -> str:
        return f"Order {self.pk} ({self.status})"


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(
        "catalog.Product", on_delete=models.PROTECT, related_name="order_items"
    )
    name = models.CharField(max_length=200)
    # The chosen option names, copied like the name and price.
    options = models.JSONField(default=list, blank=True)
    note = models.CharField(max_length=200, blank=True, default="")
    unit_price = models.DecimalField(**MONEY)
    quantity = models.PositiveIntegerField()
    line_total = models.DecimalField(**MONEY)

    class Meta:
        ordering = ["pk"]
        constraints = [
            models.CheckConstraint(
                condition=Q(quantity__gt=0), name="orders_item_quantity_positive"
            ),
            models.CheckConstraint(
                condition=Q(unit_price__gte=0), name="orders_item_price_not_negative"
            ),
            models.CheckConstraint(
                condition=Q(line_total=F("unit_price") * F("quantity")),
                name="orders_item_line_total_is_price_times_quantity",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.quantity} x {self.name}"


class OrderStatusHistory(models.Model):
    """One row per status an order enters, starting with New."""

    order = models.ForeignKey(
        Order, on_delete=models.PROTECT, related_name="status_history"
    )
    status = models.CharField(max_length=20, choices=Order.Status.choices)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="order_status_changes",
    )
    changed_at = models.DateTimeField(auto_now_add=True)
    # Why the shop rejected the order; empty for every other status.
    reason = models.CharField(
        max_length=REJECT_REASON_MAX_LENGTH, blank=True, default=""
    )
    # M9: this row undid the step before it (reason says why).
    undo = models.BooleanField(default=False)

    class Meta:
        ordering = ["changed_at", "pk"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(status="rejected") | ~Q(reason=""),
                name="orders_history_rejected_has_reason",
            ),
        ]

    def __str__(self) -> str:
        return f"Order {self.order_id} -> {self.status}"


# Orders the customer is still waiting on; they count against the limits.
OPEN_STATUSES = (
    Order.Status.NEW,
    Order.Status.ACCEPTED,
    Order.Status.PREPARING,
    Order.Status.READY,
    Order.Status.WITH_RIDER,
)


class OrderChange(models.Model):
    """An item that ran out, with an optional replacement (S3-03.1)."""

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for the customer"
        APPROVED = "approved", "Approved"
        DECLINED = "declined", "Declined"

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="changes")
    # Null once the item is removed; item_name keeps what it was.
    item = models.ForeignKey(
        OrderItem, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    item_name = models.CharField(max_length=200)
    replacement = models.ForeignKey(
        "catalog.Product",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="+",
    )
    note = models.CharField(max_length=300, blank=True, default="")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["created_at", "pk"]

    def __str__(self) -> str:
        return f"Change {self.pk} on order {self.order_id}: {self.status}"
