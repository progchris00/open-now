"""P1: online payment straight to the shop's own QR.

Openow never holds the money: the customer pays the shop in their own
GCash/Maya app and types the reference; the shop checks its own app and taps
"Payment received". A screenshot is never proof on its own.

Steps: placed and confirmed -> the shop accepts -> the customer pays within
online_pay_minutes -> the shop confirms -> Preparing. The delivery fee is
paid in cash to the rider unless the shop uses its own rider.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from .models import Order

PAYMENT_WARNING = (
    "Pay only to the QR shown on this order page. Never pay to a QR sent in chat."
)


class PaymentError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def live_qrs(shop):
    from catalog.models import PaymentQr

    return PaymentQr.objects.filter(shop=shop, status=PaymentQr.Status.APPROVED)


def online_available(shop) -> bool:
    return bool(get_setting("online_payment_enabled")) and live_qrs(shop).exists()


def online_amount_for(shop, total: Decimal, delivery_fee: Decimal) -> Decimal:
    """The shop's part; the rider collects the delivery fee at the door."""
    return total if shop.uses_own_rider else total - delivery_fee


def is_online(order: Order) -> bool:
    return order.payment_method == Order.PaymentMethod.ONLINE


def start_timer(order: Order, now=None) -> None:
    """Called when the shop accepts an online order."""
    minutes = int(get_setting("online_pay_minutes"))
    order.payment_due_at = (now or timezone.now()) + timedelta(minutes=minutes)


def _locked(order_id: int) -> Order:
    return Order.objects.select_for_update().get(pk=order_id)


def submit_payment(order_id: int, *, customer, reference: str, proof=None) -> Order:
    reference = reference.strip().upper()
    if not reference:
        raise PaymentError("reference_required", "Type the reference number.")
    with transaction.atomic():
        order = _locked(order_id)
        if order.customer_id != customer.pk or not is_online(order):
            raise Order.DoesNotExist
        if order.status != Order.Status.ACCEPTED:
            raise PaymentError(
                "not_yet", "Pay after the shop accepts the order, on this page."
            )
        if order.payment_status not in (
            Order.PaymentStatus.UNPAID,
            Order.PaymentStatus.AWAITING,
        ):
            raise PaymentError("already_paid", "This order is already paid.")
        if order.payment_due_at and timezone.now() > order.payment_due_at:
            raise PaymentError("pay_too_late", "The time to pay has passed.")
        qr = live_qrs(order.shop).first()
        order.payment_provider = qr.provider if qr else ""
        order.payment_reference = reference
        order.payment_status = Order.PaymentStatus.AWAITING
        if proof is not None:
            from core.images import ImageError, compress

            try:
                content, extension = compress(
                    proof, "proof", max_mb=float(get_setting("id_photo_max_mb"))
                )
            except ImageError as error:
                raise PaymentError(error.code, str(error)) from error
            order.payment_proof.save(f"pay-{order.pk}{extension}", content, save=False)
        try:
            with transaction.atomic():
                order.save()
        except IntegrityError as error:
            raise PaymentError(
                "reference_used", "That reference number was already used."
            ) from error
    record(who=customer, what="order.payment_sent", target=order)
    _tell_shop(
        order,
        f"Order #{order.pk}: the customer paid online, ref {reference}. "
        "Check your app, then tap Payment received.",
    )
    return order


def confirm_payment(order_id: int, *, by) -> Order:
    with transaction.atomic():
        order = _locked(order_id)
        if order.payment_status == Order.PaymentStatus.PAID:
            return order
        if order.payment_status != Order.PaymentStatus.AWAITING:
            raise PaymentError("nothing_to_confirm", "The customer has not paid yet.")
        order.payment_status = Order.PaymentStatus.PAID
        order.paid_at = timezone.now()
        order.save(update_fields=["payment_status", "paid_at"])
    record(who=by, what="order.payment_received", target=order)
    return order


def not_received(order_id: int, *, by, note: str = "") -> Order:
    """The shop can't find the payment: hold the order, open a complaint."""
    from support.models import Complaint

    with transaction.atomic():
        order = _locked(order_id)
        if order.payment_status != Order.PaymentStatus.AWAITING:
            raise PaymentError("nothing_to_confirm", "The customer has not paid yet.")
        order.payment_status = Order.PaymentStatus.DISPUTED
        order.save(update_fields=["payment_status"])
        Complaint.objects.create(
            order=order,
            reported_by=by,
            type=Complaint.Type.OTHER,
            details=(
                f"Shop says the online payment was not received. Reference "
                f"{order.payment_reference} ({order.payment_provider}), "
                f"₱{order.online_amount:,.2f}. "
                f"{'Screenshot attached. ' if order.payment_proof else ''}{note}"
            ).strip(),
        )
    record(who=by, what="order.payment_disputed", target=order)
    return order


def mark_refund_due(order: Order) -> None:
    """A paid order was cancelled or rejected: the shop refunds it."""
    hours = int(get_setting("refund_due_hours"))
    order.payment_status = Order.PaymentStatus.REFUND_DUE
    order.refund_due_at = timezone.now() + timedelta(hours=hours)
    order.save(update_fields=["payment_status", "refund_due_at"])


def refund(order_id: int, *, reference: str, by) -> Order:
    reference = reference.strip()
    if not reference:
        raise PaymentError("reference_required", "Type the refund reference.")
    with transaction.atomic():
        order = _locked(order_id)
        if order.payment_status != Order.PaymentStatus.REFUND_DUE:
            raise PaymentError("no_refund_due", "No refund is due on this order.")
        order.payment_status = Order.PaymentStatus.REFUNDED
        order.refund_reference = reference
        order.save(update_fields=["payment_status", "refund_reference"])
    record(who=by, what="order.refunded", target=order, after={"reference": reference})
    return order


def cancel_unpaid(now=None) -> int:
    """Not paid in time: cancelled for free (nothing was cooked)."""
    from .transitions import TransitionError, transition

    now = now or timezone.now()
    late = Order.objects.filter(
        payment_method=Order.PaymentMethod.ONLINE,
        status=Order.Status.ACCEPTED,
        payment_status=Order.PaymentStatus.UNPAID,
        payment_due_at__lt=now,
    )
    done = 0
    for order in late:
        try:
            transition(
                order_id=order.pk,
                to=Order.Status.CANCELLED,
                by=None,
                reason="Not paid in time",
            )
            done += 1
        except TransitionError:
            continue
    return done


def check_refunds(now=None) -> int:
    """Overdue refunds pause the shop and alert the admins."""
    from catalog.models import Shop

    now = now or timezone.now()
    overdue = Order.objects.filter(
        payment_status=Order.PaymentStatus.REFUND_DUE, refund_due_at__lt=now
    ).select_related("shop")
    paused = 0
    for order in overdue:
        shop = order.shop
        if shop.status != Shop.Status.PAUSED:
            shop.status = Shop.Status.PAUSED
            shop.save(update_fields=["status"])
            record(
                who=None,
                what="shop.paused_refund_overdue",
                target=shop,
                after={"order": order.pk},
            )
            _alert_admins(f"Refund overdue on order #{order.pk}; {shop.name} paused.")
            paused += 1
    return paused


def check_unconfirmed(now=None) -> int:
    """The shop hasn't checked a payment within online_confirm_minutes."""
    now = now or timezone.now()
    minutes = int(get_setting("online_confirm_minutes"))
    rows = Order.objects.filter(
        payment_status=Order.PaymentStatus.AWAITING,
        status=Order.Status.ACCEPTED,
    )
    alerted = 0
    for order in rows:
        sent = order.status_history.filter(status=Order.Status.ACCEPTED).last()
        due = (order.payment_due_at or now) + timedelta(minutes=minutes)
        if sent and now > due:
            _alert_admins(
                f"Order #{order.pk}: shop has not confirmed an online payment."
            )
            alerted += 1
    return alerted


def _alert_admins(text: str) -> None:
    from accounts.models import Account
    from notifications.services import notify

    for account in Account.objects.filter(role="admin").select_related("user"):
        notify(account.user, kind="payment_alert", title="Payment", body=text)


def _tell_shop(order: Order, text: str) -> None:
    from notifications.services import notify

    notify(
        order.shop.owner,
        kind="payment",
        title=f"Order #{order.pk}",
        body=text,
    )


def _tell_owner_qr_changed(shop) -> None:
    """A hijacked account swapping the QR is caught by the real owner."""
    from accounts.services import queue_sms

    mobile = getattr(getattr(shop.owner, "account", None), "mobile", "")
    if not mobile:
        return
    queue_sms(
        to=mobile,
        code="",
        message=(
            "Openow: your payment QR was changed. It shows to customers after "
            "our check. Not you? Call Openow now."
        ),
        event_key=f"payment_qr:{shop.pk}:{timezone.now():%Y%m%d%H%M%S}",
    )
