"""Order status changes (S2-15.1). Every status change goes through transition().

An order in New can be moved by the merchant's Accept, the merchant's Reject
(maybe from a second device) and, from S2-16.1, the accept timer. They can
arrive at the same moment, so transition() locks the order row first and only
then reads its status: exactly one of them wins and the others are told why.

    New -> Accepted      (merchant, before the accept deadline)
    New -> Rejected      (merchant, before the accept deadline, with a reason)
    Accepted -> Preparing -> Ready   (merchant, S2-17.1)
    Ready -> With rider              (merchant confirms the cash, S3-12.1)
    With rider -> Delivered          (rider, after collecting, S3-14.1)

S2-16.1 adds New -> Cancelled to ALLOWED and calls accept_deadline() from its
timer, so the timer and this API can never disagree about "too late".
"""

from __future__ import annotations

from datetime import datetime, timedelta

from django.db import transaction
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from . import notify
from .models import Order, OrderStatusHistory

ALLOWED: dict[str, frozenset[str]] = {
    Order.Status.NEW: frozenset(
        {Order.Status.ACCEPTED, Order.Status.REJECTED, Order.Status.CANCELLED}
    ),
    # S2-17.1: the shop prepares the order and marks it Ready.
    Order.Status.ACCEPTED: frozenset({Order.Status.PREPARING, Order.Status.CANCELLED}),
    Order.Status.PREPARING: frozenset({Order.Status.READY}),
    # S3-12.1: the shop confirms the rider paid; S3-14.1: the rider delivers.
    # A Ready order no rider took can be cancelled (S3-05.1, orders.cancel).
    Order.Status.READY: frozenset({Order.Status.WITH_RIDER, Order.Status.CANCELLED}),
    Order.Status.WITH_RIDER: frozenset({Order.Status.DELIVERED, Order.Status.FAILED}),
}

# Every status a transition can lead to; repeating one is answered, not refused.
TARGETS = frozenset().union(*ALLOWED.values())

# Statuses that are a shop's decision on a New order.
DECISIONS = frozenset({Order.Status.ACCEPTED, Order.Status.REJECTED})


class TransitionError(Exception):
    """A status change that was refused. code is one of:

    not_allowed      the order is not in a status that can move there
    deadline_passed  the accept window (accept_minutes) has closed
    reason_required  a rejection without a reason
    """

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def accept_deadline(order: Order) -> datetime:
    """When the shop's time to decide ends.

    accept_minutes is read every time, so an admin change applies to the next
    check, as the card asks.
    """
    # C3: the shop's time starts when the customer confirms the order.
    start = order.confirmed_at or order.created_at
    return start + timedelta(minutes=int(get_setting("accept_minutes")))


def latest_reason(order: Order) -> str | None:
    """The reason on the order's Rejected history row, or None."""
    if order.status != Order.Status.REJECTED:
        return None
    return (
        order.status_history.filter(status=Order.Status.REJECTED)
        .values_list("reason", flat=True)
        .last()
    )


def transition(
    *,
    order_id: int,
    to: str,
    by,
    reason: str = "",
    now: datetime | None = None,
) -> tuple[Order, bool]:
    """Move the order to `to`. Returns (order, changed).

    changed is False when the order already made exactly this decision, so a
    repeated tap is answered the same way and nothing is written twice.
    Raises TransitionError for anything refused, and Order.DoesNotExist.
    """
    reason = reason.strip()
    if to == Order.Status.REJECTED and not reason:
        raise TransitionError("reason_required", "A rejection needs a reason.")

    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)
        before = order.status

        if (
            before == to
            and to in TARGETS
            and (to != Order.Status.REJECTED or latest_reason(order) == reason)
        ):
            return order, False
        if to not in ALLOWED.get(before, frozenset()):
            raise TransitionError(
                "not_allowed", f"An order that is {before} cannot become {to}."
            )
        if (
            to in (Order.Status.ACCEPTED, Order.Status.REJECTED)
            and order.confirmed_at is None
        ):
            # C3: the shop can't see an order before the customer confirms it.
            raise TransitionError(
                "needs_confirmation",
                "Wait for the customer to confirm this order with the SMS code.",
            )
        if (
            to == Order.Status.PREPARING
            and order.changes.filter(status="pending").exists()
        ):
            raise TransitionError(
                "change_pending",
                "Wait for the customer to answer the change before preparing.",
            )
        if to in DECISIONS and (now or timezone.now()) > accept_deadline(order):
            raise TransitionError(
                "deadline_passed", "The time to accept this order has passed."
            )

        if to == Order.Status.REJECTED and reason == "Senior/PWD ID not valid":
            from accounts.discount_ids import mark_rejected

            mark_rejected(order)
        online = order.payment_method == Order.PaymentMethod.ONLINE
        if (
            to == Order.Status.PREPARING
            and online
            and order.payment_status != Order.PaymentStatus.PAID
        ):
            # P1: nothing is cooked before the shop sees the money in its app.
            raise TransitionError(
                "payment_pending",
                "Check your GCash/Maya app and tap Payment received first.",
            )
        order.status = to
        fields = ["status"]
        if to == Order.Status.ACCEPTED and online:
            from .payments import start_timer

            start_timer(order, now)
            fields.append("payment_due_at")
        order.save(update_fields=fields)
        if to in (Order.Status.CANCELLED, Order.Status.REJECTED) and (
            order.payment_status == Order.PaymentStatus.PAID
        ):
            from .payments import mark_refund_due

            mark_refund_due(order)
        OrderStatusHistory.objects.create(
            order=order, status=to, changed_by=by, reason=reason
        )
        if to in (
            Order.Status.DELIVERED,
            Order.Status.CANCELLED,
            Order.Status.REJECTED,
            Order.Status.FAILED,
        ):
            from loyalty.services import on_status

            on_status(order, to)
        after = {"status": to}
        if reason:
            after["reason"] = reason
        record(
            who=by,
            what=f"order.{to}",
            target=order,
            before={"status": before},
            after=after,
        )
        # robust: the decision is already committed, so a broker outage is
        # logged instead of turning it into a failed request.
        transaction.on_commit(
            lambda: notify.order_status_changed(order.pk, to), robust=True
        )

    return order, True


# M9: a step tapped by mistake can be undone shortly after, with a reason.
UNDO: dict[str, str] = {
    Order.Status.PREPARING: Order.Status.ACCEPTED,
    Order.Status.READY: Order.Status.PREPARING,
}


def undo_step(*, order_id: int, by, reason: str, now: datetime | None = None) -> Order:
    """Move the order one step back. Raises TransitionError:
    reason_required, undo_not_allowed, undo_too_late."""
    reason = reason.strip()
    if not reason:
        raise TransitionError("reason_required", "Say why you undo this step.")
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_id)
        before = order.status
        back = UNDO.get(before)
        if back is None:
            raise TransitionError(
                "undo_not_allowed", f"An order that is {before} cannot be undone."
            )
        if order.rider_id is not None or order.cash_records.exists():
            raise TransitionError(
                "undo_not_allowed",
                "A rider has the order or cash was recorded; it can't be undone.",
            )
        step = order.status_history.filter(status=before).last()
        limit = timedelta(minutes=int(get_setting("status_undo_minutes")))
        if step is None or (now or timezone.now()) - step.changed_at > limit:
            raise TransitionError("undo_too_late", "The time to undo has passed.")
        order.status = back
        order.save(update_fields=["status"])
        OrderStatusHistory.objects.create(
            order=order, status=back, changed_by=by, reason=reason, undo=True
        )
        record(
            who=by,
            what="order.undone",
            target=order,
            before={"status": before},
            after={"status": back, "reason": reason},
        )
        transaction.on_commit(
            lambda: notify.order_status_changed(order.pk, back), robust=True
        )
    return order
