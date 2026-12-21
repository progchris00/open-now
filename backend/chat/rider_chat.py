"""UI44-2: who may read and write the rider-customer chat of an order, and
when. Open while the order is ready or with its rider; read-only for an hour
after it ends; then gone. Anyone else gets nothing (the views answer 404)."""

from __future__ import annotations

from datetime import timedelta

from django.utils import timezone

from orders.models import Order

from .models import RiderMessage
from .services import ENDED, RATE_PER_MINUTE, ChatError

OPEN = (Order.Status.READY, Order.Status.WITH_RIDER)
READ_AFTER_END = timedelta(hours=1)
MAX_LENGTH = 500


def side_of(order: Order, user) -> str | None:
    if order.customer_id == user.pk:
        return RiderMessage.Side.CUSTOMER
    rider = order.rider
    if rider is not None and rider.user_id == user.pk:
        return RiderMessage.Side.RIDER
    return None


def ended_at(order: Order):
    step = order.status_history.filter(status__in=ENDED).order_by("-changed_at").first()
    return step.changed_at if step else None


def is_open(order: Order) -> bool:
    return order.rider_id is not None and order.status in OPEN


def visible(order: Order) -> bool:
    """Open, or ended less than an hour ago (read-only)."""
    if order.rider_id is None:
        return False
    if is_open(order):
        return True
    if order.status in ENDED:
        when = ended_at(order)
        return when is not None and timezone.now() - when < READ_AFTER_END
    # Accepted or preparing: nothing to read yet, but the rider is on it.
    return True


def unread_for(order: Order, side: str) -> int:
    return (
        RiderMessage.objects.filter(order=order, read_at__isnull=True)
        .exclude(side=side)
        .count()
    )


def send(order: Order, user, side: str, body: str) -> RiderMessage:
    if not is_open(order):
        raise ChatError("chat_closed", "This chat is closed.", 409)
    since = timezone.now() - timedelta(minutes=1)
    if (
        RiderMessage.objects.filter(sender=user, created_at__gte=since).count()
        >= RATE_PER_MINUTE
    ):
        raise ChatError(
            "too_fast", "Slow down: wait a minute before sending more.", 429
        )
    return RiderMessage.objects.create(
        order=order, sender=user, side=side, body=body.strip()
    )


def mark_read(order: Order, side: str) -> int:
    return (
        RiderMessage.objects.filter(order=order, read_at__isnull=True)
        .exclude(side=side)
        .update(read_at=timezone.now())
    )
