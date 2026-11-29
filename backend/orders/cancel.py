"""Cancelling orders (S2-16.1, S3-05.1).

- cancel_unaccepted: the accept timer cancels an order the shop never
  accepted within accept_minutes.
- cancel_by_customer: free while New or Accepted; for a Ready order only
  when no rider took it within no_rider_cancel_minutes. Never once a rider
  has the order.

Both go through orders.transitions (row lock, history with the reason,
audit, status event after commit).
"""

from __future__ import annotations

from datetime import datetime, timedelta

from django.db import transaction
from django.utils import timezone

from settings_store.cache import get_setting

from .models import Order
from .transitions import TransitionError, accept_deadline, transition

NOT_ACCEPTED_REASON = "The shop did not accept in time."
NOT_CONFIRMED_REASON = "Not confirmed by the customer in time."
FREE = (Order.Status.NEW, Order.Status.ACCEPTED)


class CancelError(Exception):
    """code: too_late"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def ready_since(order: Order) -> datetime | None:
    row = order.status_history.filter(status=Order.Status.READY).last()
    return row.changed_at if row else None


def can_customer_cancel(order: Order, now: datetime | None = None) -> bool:
    if order.status in FREE:
        return True
    if order.status != Order.Status.READY or order.rider_id is not None:
        return False
    since = ready_since(order)
    wait = timedelta(minutes=int(get_setting("no_rider_cancel_minutes")))
    return since is not None and (now or timezone.now()) >= since + wait


def _withdraw_offers(order_id: int) -> None:
    from riders.models import Offer

    Offer.objects.filter(order_id=order_id, result=Offer.Result.PENDING).update(
        result=Offer.Result.WITHDRAWN, answered_at=timezone.now()
    )


@transaction.atomic
def cancel_by_customer(order_id: int, customer, reason: str = "") -> Order:
    order = Order.objects.select_for_update().get(pk=order_id, customer=customer)
    if order.status == Order.Status.CANCELLED:
        return order
    if not can_customer_cancel(order):
        raise CancelError(
            "too_late",
            "The shop is already preparing your order, so it can't be cancelled.",
        )
    _withdraw_offers(order.pk)
    order, _ = transition(
        order_id=order.pk,
        to=Order.Status.CANCELLED,
        by=customer,
        reason=reason.strip() or "Cancelled by the customer.",
    )
    return order


def cancel_unaccepted(order_id: int, now: datetime | None = None) -> str | None:
    """Run by the accept timer. Returns the order's status (None if gone)."""
    order = Order.objects.filter(pk=order_id).first()
    if order is None:
        return None
    if order.status != Order.Status.NEW or (now or timezone.now()) < accept_deadline(
        order
    ):
        return order.status
    try:
        order, _ = transition(
            order_id=order.pk,
            to=Order.Status.CANCELLED,
            by=None,
            reason=NOT_ACCEPTED_REASON,
        )
    except TransitionError:
        order.refresh_from_db()
    return order.status


def cancel_unconfirmed(order_id: int, now: datetime | None = None) -> str | None:
    """Run by the unusual confirm timer (S3-02.1): an unusual order the
    customer never confirmed is cancelled, with nothing owed."""
    from .services import confirm_by

    order = Order.objects.filter(pk=order_id).first()
    if order is None:
        return None
    deadline = confirm_by(order)
    if (
        deadline is None
        or order.confirmed_at is not None
        or order.status != Order.Status.NEW
        or (now or timezone.now()) < deadline
    ):
        return order.status
    try:
        order, _ = transition(
            order_id=order.pk,
            to=Order.Status.CANCELLED,
            by=None,
            reason=NOT_CONFIRMED_REASON,
        )
    except TransitionError:
        order.refresh_from_db()
    return order.status
