"""Request and response shapes of the customer order API (S2-08.1, S2-12)."""

from datetime import datetime

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from places.fields import PlaceField, with_place

from .models import IDEMPOTENCY_KEY_MAX_LENGTH, MAX_QUANTITY, Order, OrderItem
from .services import CartLine, Delivery

MONEY = {"max_digits": 10, "decimal_places": 2}


class LineSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_QUANTITY)
    option_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=False, default=list
    )
    note = serializers.CharField(
        max_length=200, required=False, allow_blank=True, default=""
    )


class PinSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)


def cart_lines(data) -> list[CartLine]:
    return [
        CartLine(
            product_id=line["product_id"],
            quantity=line["quantity"],
            option_ids=tuple(line["option_ids"]),
            note=line["note"],
        )
        for line in data["lines"]
    ]


def pin_of(data) -> tuple[float, float] | None:
    pin = data.get("pin")
    return (pin["lat"], pin["lng"]) if pin else None


class QuoteRequestSerializer(serializers.Serializer):
    lines = LineSerializer(many=True, allow_empty=False)
    pin = PinSerializer(required=False)
    senior_pwd = serializers.BooleanField(required=False, default=False)


class QuotedLineSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(source="product.pk")
    name = serializers.CharField(source="product.name")
    options = serializers.SerializerMethodField()
    quantity = serializers.IntegerField(source="line.quantity")
    unit_price = serializers.DecimalField(**MONEY)

    def get_options(self, priced) -> list[str]:
        return [option.name for option in priced.options]


class QuoteSerializer(serializers.Serializer):
    shop_id = serializers.IntegerField(source="shop.pk")
    lines = QuotedLineSerializer(many=True)
    items_total = serializers.DecimalField(source="totals.items_total", **MONEY)
    delivery_fee = serializers.DecimalField(source="totals.delivery_fee", **MONEY)
    service_fee = serializers.DecimalField(source="totals.service_fee", **MONEY)
    discount = serializers.DecimalField(source="totals.discount", **MONEY)
    discount_percent = serializers.DecimalField(
        source="shop.senior_pwd_percent", max_digits=5, decimal_places=2
    )
    total = serializers.DecimalField(source="totals.total", **MONEY)
    # C1: for the pin picker on the checkout map.
    shop_location = PinSerializer()
    distance_km = serializers.DecimalField(max_digits=8, decimal_places=2)
    far = serializers.BooleanField()
    deliverable = serializers.BooleanField()
    undeliverable_reason = serializers.CharField()
    # P1: the shop has an approved QR and online payment is switched on.
    online_available = serializers.SerializerMethodField()

    def get_online_available(self, result) -> bool:
        from .payments import online_available

        return online_available(result.shop)


class PlaceOrderSerializer(QuoteRequestSerializer):
    # C8: the pin is required to place an order (the quote may skip it).
    pin = PinSerializer()
    discount_id = serializers.IntegerField(required=False, allow_null=True)
    # P1: cash on delivery, or online to the shop's own approved QR.
    payment_method = serializers.ChoiceField(
        choices=["cod", "online"], required=False, default="cod"
    )
    # T2: above the cash limit, pay this part online first, the rest in cash.
    downpayment = serializers.BooleanField(required=False, default=False)
    # T3: one Balik Suki reward per order.
    reward_id = serializers.IntegerField(required=False, allow_null=True)
    name = serializers.CharField(max_length=120)
    barangay = serializers.CharField(max_length=120, required=False)
    # UI15-3: the PSGC barangay; it fills the barangay text.
    place = PlaceField()
    street = serializers.CharField(max_length=200)
    landmark = serializers.CharField(max_length=200)
    note = serializers.CharField(
        max_length=300, required=False, allow_blank=True, default=""
    )
    bill = serializers.DecimalField(**MONEY, min_value=0)
    # A4: the total the customer saw; a different server total is refused.
    expected_total = serializers.DecimalField(**MONEY, required=False)

    def validate(self, attrs):
        return with_place(super().validate(attrs))

    def delivery(self, mobile: str) -> Delivery:
        data = self.validated_data
        return Delivery(
            name=data["name"],
            mobile=mobile,
            barangay=data["barangay"],
            place=data.get("place"),
            street=data["street"],
            landmark=data["landmark"],
            note=data["note"],
            pin=pin_of(data),
        )


class PlacementErrorSerializer(serializers.Serializer):
    field = serializers.CharField()
    detail = serializers.CharField()


class OrderItemSerializer(serializers.ModelSerializer):
    options = serializers.ListField(child=serializers.CharField(), read_only=True)

    class Meta:
        model = OrderItem
        fields = [
            "id",
            "name",
            "options",
            "note",
            "unit_price",
            "quantity",
            "line_total",
        ]


class OrderShopSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class HistorySerializer(serializers.Serializer):
    status = serializers.CharField()
    changed_at = serializers.DateTimeField()
    reason = serializers.CharField()


class OrderSummarySerializer(serializers.ModelSerializer):
    shop = OrderShopSerializer()

    reason = serializers.SerializerMethodField()
    reviewed = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = [
            "id",
            "status",
            "shop",
            "total",
            "created_at",
            "reason",
            "reviewed",
        ]

    def get_reason(self, order) -> str:
        """C9: why a cancelled or rejected order ended."""
        rows = [row for row in order.status_history.all() if row.reason]
        return rows[-1].reason if rows else ""

    def get_reviewed(self, order) -> bool:
        return hasattr(order, "review")


class OrderChangeSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    item = serializers.IntegerField(source="item_id", allow_null=True)
    item_name = serializers.CharField()
    replacement = serializers.IntegerField(source="replacement_id", allow_null=True)
    replacement_name = serializers.SerializerMethodField()
    replacement_price = serializers.SerializerMethodField()
    note = serializers.CharField()
    status = serializers.CharField()
    created_at = serializers.DateTimeField()

    def get_replacement_name(self, change) -> str | None:
        return change.replacement.name if change.replacement else None

    @extend_schema_field(serializers.DecimalField(**MONEY, allow_null=True))
    def get_replacement_price(self, change):
        return str(change.replacement.price) if change.replacement else None


class OrderRiderSerializer(serializers.Serializer):
    name = serializers.CharField(allow_blank=True)
    mobile = serializers.CharField()


# The rider is the customer's contact only while they have the order.
RIDER_VISIBLE = (Order.Status.READY, Order.Status.WITH_RIDER)


class MyOrderReviewSerializer(serializers.Serializer):
    """C9: the customer's own review of the order."""

    id = serializers.IntegerField()
    shop_rating = serializers.IntegerField()
    rider_rating = serializers.IntegerField(allow_null=True)
    comment = serializers.CharField()
    shop_reply = serializers.CharField()


class OrderPaymentSerializer(serializers.Serializer):
    """P1: how this order is paid, and the shop's QR once it may be paid."""

    method = serializers.CharField()
    status = serializers.CharField()
    online_amount = serializers.DecimalField(**MONEY)
    door_amount = serializers.DecimalField(**MONEY)
    pay_by = serializers.DateTimeField(allow_null=True)
    reference = serializers.CharField()
    refund_reference = serializers.CharField()
    qr_provider = serializers.CharField(allow_null=True)
    qr_account_name = serializers.CharField(allow_null=True)


class OrderSerializer(serializers.ModelSerializer):
    """The customer's view of an order."""

    shop = OrderShopSerializer()
    can_cancel = serializers.SerializerMethodField()
    confirm_by = serializers.SerializerMethodField()
    resend_after = serializers.SerializerMethodField()
    rider = serializers.SerializerMethodField()
    # UI44-2: the rider's unread messages to this customer.
    rider_chat_unread = serializers.SerializerMethodField()
    changes = OrderChangeSerializer(many=True)
    items = OrderItemSerializer(many=True)
    payment = serializers.SerializerMethodField()
    review = serializers.SerializerMethodField()
    history = HistorySerializer(source="status_history", many=True)

    class Meta:
        model = Order
        fields = [
            "rider_chat_unread",
            "id",
            "status",
            "shop",
            "items",
            "items_total",
            "delivery_fee",
            "service_fee",
            "discount",
            "discount_percent",
            "total",
            "bill",
            "change",
            "senior_pwd",
            "needs_shop_call",
            "unusual",
            "confirmed_at",
            "confirm_by",
            "resend_after",
            "customer_name",
            "barangay",
            "street",
            "landmark",
            "delivery_note",
            "created_at",
            "can_cancel",
            "rider",
            "changes",
            "payment",
            "review",
            "history",
        ]

    @extend_schema_field(OrderPaymentSerializer)
    def get_payment(self, order) -> dict:
        from riders.dispatch import door_amount

        from .payments import live_qrs

        qr = None
        if order.payment_method == "online" and order.status == "accepted":
            qr = live_qrs(order.shop).first()
        return {
            "method": order.payment_method,
            "status": order.payment_status,
            "online_amount": order.online_amount,
            "door_amount": door_amount(order),
            "pay_by": order.payment_due_at,
            "reference": order.payment_reference,
            "refund_reference": order.refund_reference,
            "qr_provider": qr.get_provider_display() if qr else None,
            "qr_account_name": qr.account_name if qr else None,
        }

    @extend_schema_field(MyOrderReviewSerializer(allow_null=True))
    def get_review(self, order) -> dict | None:
        review = getattr(order, "review", None)
        return MyOrderReviewSerializer(review).data if review else None

    def get_rider_chat_unread(self, order) -> int:
        if order.rider_id is None:
            return 0
        return order.rider_messages.filter(side="rider", read_at__isnull=True).count()

    @extend_schema_field(OrderRiderSerializer(allow_null=True))
    def get_rider(self, order) -> dict | None:
        if order.rider_id is None or order.status not in RIDER_VISIBLE:
            return None
        return {"name": order.rider.name, "mobile": order.rider.user.account.mobile}

    def get_confirm_by(self, order) -> datetime | None:
        from .codes import confirm_by

        return confirm_by(order)

    def get_resend_after(self, order) -> datetime | None:
        from .codes import resend_after

        return resend_after(order)

    def get_can_cancel(self, order) -> bool:
        from .cancel import can_customer_cancel

        return can_customer_cancel(order)


class CancelSerializer(serializers.Serializer):
    # Q1: cancelling needs a reason (confirm with reason).
    reason = serializers.CharField(max_length=300)


IDEMPOTENCY_HEADER_HELP = (
    f"1 to {IDEMPOTENCY_KEY_MAX_LENGTH} characters; resending the same order "
    "with the same key returns the first one."
)


class ProposeChangeSerializer(serializers.Serializer):
    item = serializers.IntegerField(min_value=1)
    replacement = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    note = serializers.CharField(max_length=300, required=False, allow_blank=True)


class DeclineChangeSerializer(serializers.Serializer):
    cancel = serializers.BooleanField(required=False, default=False)


class OrderCodeSerializer(serializers.Serializer):
    code = serializers.RegexField(r"^\s*\d{6}\s*$", max_length=12)


class OrderCodeErrorSerializer(serializers.Serializer):
    code = serializers.CharField()
    detail = serializers.CharField()
    tries_left = serializers.IntegerField(required=False)


class ResendCodeSerializer(serializers.Serializer):
    resend_after = serializers.DateTimeField(allow_null=True)
