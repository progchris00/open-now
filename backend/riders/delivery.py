"""Pick up, pay the shop, deliver, collect and mark Delivered (plan 8.2).

    pay_shop       S3-11.1  the rider pays the shop items + fee at pickup
    shop_received  S3-12.1  the shop confirms the cash: Ready -> With rider
    cash_issue     S3-12.1  the shop reports a cash problem for the admins
    collect        S3-13.1  the rider collects the cash and gives change
    deliver        S3-14.1  after collecting: With rider -> Delivered

Every peso is a never-edited cash record (cash.services.record_cash), and
the rider's cash on hand follows them: it never holds anyone else's money.
Each step is safe to repeat.
"""

from __future__ import annotations

from decimal import Decimal

from django.db import transaction
from django.db.models import F
from django.utils import timezone

from audit.log import record
from cash.models import CashRecord
from cash.services import record_cash
from orders.models import Order
from orders.transitions import TransitionError, transition

from .dispatch import door_amount, pickup_amount
from .models import Rider

Party = CashRecord.Party
Type = CashRecord.Type


class DeliveryError(Exception):
    """code: not_yours | wrong_status | not_enough_cash | not_paid | short |
    not_collected"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _locked(order_id: int) -> Order:
    return Order.objects.select_for_update().get(pk=order_id)


def _riders_order(order_id: int, rider: Rider) -> Order:
    order = _locked(order_id)
    if order.rider_id != rider.pk:
        raise DeliveryError("not_yours", "This is not your order.")
    return order


def _has_pickup_photo(order: Order) -> bool:
    from .models import PickupPhoto

    return PickupPhoto.objects.filter(order=order).exists()


def _require_pickup_photo(order: Order) -> None:
    if not _has_pickup_photo(order):
        raise DeliveryError(
            "pickup_photo_required", "Take a photo of the order before collecting."
        )


def save_pickup_photo(order_id: int, rider: Rider, upload):
    """R2: after the shop confirms the cash, the rider's photo of the order.
    Retaking replaces it until the cash is collected. Raises PhotoError for a
    bad image and DeliveryError otherwise."""
    from catalog.photos import prepared

    from .models import PickupPhoto

    with transaction.atomic():
        order = _riders_order(order_id, rider)
        if order.status != Order.Status.WITH_RIDER or _has(
            order, Type.CUSTOMER_PAYMENT
        ):
            raise DeliveryError(
                "wrong_status", "Take the photo after the shop confirms the cash."
            )
        content, extension = prepared(upload, "pickup_photo_max_mb", "proof")
        photo = PickupPhoto.objects.filter(order=order).first()
        old = photo.image.name if photo else None
        if photo is None:
            photo = PickupPhoto(order=order, rider=rider)
        photo.rider = rider
        photo.image.save(f"order-{order.pk}{extension}", content, save=True)
        if old and old != photo.image.name:
            photo.image.storage.delete(old)
        record(who=rider.user, what="order.pickup_photo_added", target=order)
    return photo


def _has_delivery_photo(order: Order) -> bool:
    from .models import DeliveryPhoto

    return DeliveryPhoto.objects.filter(order=order).exclude(image="").exists()


def save_delivery_photo(order_id: int, rider: Rider, upload):
    """UI11-3: the rider's photo of the package at the door, before Delivered.
    Retaking replaces it until the order is delivered."""
    from catalog.photos import prepared

    from .models import DeliveryPhoto

    with transaction.atomic():
        order = _riders_order(order_id, rider)
        if order.status != Order.Status.WITH_RIDER:
            raise DeliveryError(
                "wrong_status", "Take this photo at the customer's door."
            )
        content, extension = prepared(upload, "pickup_photo_max_mb", "proof")
        photo = DeliveryPhoto.objects.filter(order=order).first()
        old = photo.image.name if photo else None
        if photo is None:
            photo = DeliveryPhoto(order=order, rider=rider)
        photo.rider = rider
        photo.image.save(f"order-{order.pk}{extension}", content, save=True)
        if old and old != photo.image.name:
            photo.image.storage.delete(old)
        record(who=rider.user, what="order.delivery_photo_added", target=order)
    return photo


def _has(order: Order, kind: str) -> bool:
    return CashRecord.objects.filter(order=order, type=kind).exists()


@transaction.atomic
def pay_shop(order_id: int, rider: Rider) -> Order:
    order = _riders_order(order_id, rider)
    if _has(order, Type.SHOP_PAYOUT):
        return order
    if order.status != Order.Status.READY:
        raise DeliveryError("wrong_status", "Pick up only an order that is Ready.")
    amount = pickup_amount(order)
    if amount == 0:
        # P1: an online order is already paid to the shop.
        return order
    rider = Rider.objects.select_for_update().get(pk=rider.pk)
    if rider.cash_on_hand < amount:
        raise DeliveryError("not_enough_cash", "You don't have enough cash on hand.")
    record_cash(
        order=order,
        type=Type.SHOP_PAYOUT,
        amount=amount,
        from_party=Party.RIDER,
        to_party=Party.SHOP,
        created_by=rider.user,
    )
    Rider.objects.filter(pk=rider.pk).update(cash_on_hand=F("cash_on_hand") - amount)
    return order


@transaction.atomic
def shop_received(order_id: int, *, by) -> Order:
    order = _locked(order_id)
    if order.status == Order.Status.WITH_RIDER:
        return order
    if pickup_amount(order) > 0 and not _has(order, Type.SHOP_PAYOUT):
        raise DeliveryError("not_paid", "The rider has not paid for this order yet.")
    try:
        order, _ = transition(order_id=order.pk, to=Order.Status.WITH_RIDER, by=by)
    except TransitionError as error:
        raise DeliveryError("wrong_status", str(error)) from error
    return order


@transaction.atomic
def cash_issue(order_id: int, reason: str, *, by) -> Order:
    order = _locked(order_id)
    order.cash_issue = reason
    order.save(update_fields=["cash_issue"])
    record(who=by, what="order.cash_issue", target=order, after={"reason": reason})
    return order


@transaction.atomic
def collect(order_id: int, rider: Rider, amount_received: Decimal) -> Decimal:
    """Record the customer's cash and the change. Returns the change."""
    order = _riders_order(order_id, rider)
    due = door_amount(order)
    paid = CashRecord.objects.filter(order=order, type=Type.CUSTOMER_PAYMENT).first()
    if paid is not None:
        return paid.amount - due
    if order.status != Order.Status.WITH_RIDER:
        raise DeliveryError("wrong_status", "Collect only after the shop hands over.")
    _require_pickup_photo(order)
    if amount_received < due:
        raise DeliveryError(
            "short", f"The customer must pay ₱{due:,.2f}. Never mark it paid."
        )
    if due == 0:
        return Decimal("0")
    record_cash(
        order=order,
        type=Type.CUSTOMER_PAYMENT,
        amount=amount_received,
        from_party=Party.CUSTOMER,
        to_party=Party.RIDER,
        created_by=rider.user,
    )
    change = amount_received - due
    if change > 0:
        record_cash(
            order=order,
            type=Type.CHANGE,
            amount=change,
            from_party=Party.RIDER,
            to_party=Party.CUSTOMER,
            created_by=rider.user,
        )
    Rider.objects.filter(pk=rider.pk).update(cash_on_hand=F("cash_on_hand") + due)
    return change


@transaction.atomic
def deliver(order_id: int, rider: Rider) -> Order:
    order = _riders_order(order_id, rider)
    if order.status == Order.Status.DELIVERED:
        return order
    _require_pickup_photo(order)
    from settings_store.cache import get_setting

    if get_setting("delivery_photo_required") and not _has_delivery_photo(order):
        raise DeliveryError(
            "delivery_photo_required", "Take a photo of the package at the door first."
        )
    if door_amount(order) > 0 and not _has(order, Type.CUSTOMER_PAYMENT):
        raise DeliveryError("not_collected", "Collect the cash before Delivered.")
    try:
        order, _ = transition(
            order_id=order.pk, to=Order.Status.DELIVERED, by=rider.user
        )
    except TransitionError as error:
        raise DeliveryError("wrong_status", str(error)) from error
    if order.customer_id:
        from accounts.tiers import refresh_tier

        refresh_tier(order.customer)
    return order


FAIL_REASONS = ("unreachable", "refused", "short")


@transaction.atomic
def fail_delivery(
    order_id: int, rider: Rider, reason: str, *, calls: int, waited_minutes: int
) -> Order:
    """With rider -> Failed delivery (S4-02.1). Unreachable only after
    failed_calls calls and failed_wait_minutes of waiting. Never marked paid."""
    from settings_store.cache import get_setting

    order = _riders_order(order_id, rider)
    if order.status == Order.Status.FAILED:
        return order
    if order.status != Order.Status.WITH_RIDER or _has(order, Type.CUSTOMER_PAYMENT):
        raise DeliveryError("wrong_status", "Only an undelivered order can fail.")
    if reason == "unreachable" and (
        calls < int(get_setting("failed_calls"))
        or waited_minutes < int(get_setting("failed_wait_minutes"))
    ):
        raise DeliveryError(
            "not_yet",
            f"Call {get_setting('failed_calls')} times and wait "
            f"{get_setting('failed_wait_minutes')} minutes first.",
        )
    order, _ = transition(
        order_id=order.pk,
        to=Order.Status.FAILED,
        by=rider.user,
        reason=f"{reason}; {calls} calls; waited {waited_minutes} min",
    )
    strike = {"refused": "refused", "short": "not_collected"}.get(reason)
    if reason == "unreachable" and order.payment_method == "cod":
        strike = "unreachable"
    if strike:
        from support.services import hold_after_refusal

        hold_after_refusal(order, strike)
    return order


@transaction.atomic
def return_received(order_id: int, *, by) -> Order:
    """The shop takes the items back (S4-04.1) and refunds the rider what
    they paid at pickup plus the return_fee."""
    from settings_store.cache import get_setting

    order = _locked(order_id)
    if order.returned_at is not None:
        return order
    if order.status != Order.Status.FAILED:
        raise DeliveryError("wrong_status", "Only a failed delivery comes back.")
    refund = CashRecord.objects.filter(order=order, type=Type.SHOP_PAYOUT).first()
    fee = Decimal(str(get_setting("return_fee"))).quantize(Decimal("0.01"))
    paid_back = Decimal("0")
    if refund is not None:
        record_cash(
            order=order,
            type=Type.REFUND,
            amount=refund.amount,
            from_party=Party.SHOP,
            to_party=Party.RIDER,
            created_by=by,
        )
        paid_back += refund.amount
    if fee > 0 and order.rider_id is not None:
        record_cash(
            order=order,
            type=Type.RETURN_FEE,
            amount=fee,
            from_party=Party.SHOP,
            to_party=Party.RIDER,
            created_by=by,
        )
        paid_back += fee
    if order.rider_id is not None and paid_back:
        Rider.objects.filter(pk=order.rider_id).update(
            cash_on_hand=F("cash_on_hand") + paid_back
        )
    order.returned_at = timezone.now()
    order.save(update_fields=["returned_at"])
    record(
        who=by,
        what="order.returned",
        target=order,
        after={
            "refund": str(paid_back - (fee if order.rider_id else 0)),
            "fee": str(fee),
        },
    )
    return order


@transaction.atomic
def admin_mark_delivered(order_id: int, by, reason: str) -> Order:
    """UI11-3: an admin marks a with-rider order delivered without the
    delivery photo (a broken camera must not block the rider), with a reason.
    The cash must still be collected first."""
    order = Order.objects.select_for_update().get(pk=order_id)
    if order.status != Order.Status.WITH_RIDER:
        raise DeliveryError(
            "wrong_status", "Only an order with a rider can be marked delivered."
        )
    if door_amount(order) > 0 and not _has(order, Type.CUSTOMER_PAYMENT):
        raise DeliveryError("not_collected", "The rider must record the cash first.")
    try:
        order, _ = transition(order_id=order.pk, to=Order.Status.DELIVERED, by=by)
    except TransitionError as error:
        raise DeliveryError("wrong_status", str(error)) from error
    record(
        who=by,
        what="order.marked_delivered_by_admin",
        target=order,
        after={"reason": reason},
    )
    return order
