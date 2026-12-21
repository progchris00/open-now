from celery import shared_task
from django.db import transaction

from settings_store.cache import get_setting

from .models import Order


@shared_task
def accept_timer_expired(order_id: int) -> str | None:
    """Fires accept_minutes after an order is placed (S2-16.1): an order the
    shop still hasn't accepted is cancelled. Returns its status."""
    from .cancel import cancel_unaccepted

    return cancel_unaccepted(order_id)


@shared_task
def order_code_expired(order_id: int, now=None) -> str | None:
    """Fires order_code_minutes after an order is placed (C3): an order the
    customer never confirmed with the SMS code is cancelled. Returns its
    status."""
    from .cancel import cancel_unconfirmed

    return cancel_unconfirmed(order_id, now=now)


@shared_task
def unusual_confirm_expired(order_id: int, now=None) -> str | None:
    """Kept for timers queued before C3; new orders use order_code_expired.
    Fires unusual_confirm_minutes after an unusual order is placed
    (S3-02.1). Returns its status."""
    from .cancel import cancel_unconfirmed

    return cancel_unconfirmed(order_id, now=now)


@shared_task
def order_status_changed(order_id: int, status: str) -> str | None:
    """Queued after an order's status change commits (see orders.notify).

    Texts the customer (S3-16.1). Ready starts the rider offers (S3-09) and
    the no-rider check. Returns the order's current status (None if gone).
    """
    from . import messages

    messages.status_text(order_id, status)
    if status == Order.Status.READY:
        from riders import dispatch

        dispatch.offer_next(order_id)
        transaction.on_commit(
            lambda: no_rider_check.apply_async(
                args=[order_id],
                countdown=int(get_setting("no_rider_cancel_minutes")) * 60,
            ),
            robust=True,
        )
    return Order.objects.filter(pk=order_id).values_list("status", flat=True).first()


@shared_task
def new_order_alert(order_id: int) -> None:
    """Text the shop about a new order (S3-17.1)."""
    from .messages import new_order_text

    new_order_text(order_id)


@shared_task
def no_rider_check(order_id: int) -> None:
    """no_rider_cancel_minutes after Ready: tell the customer if no rider
    took the order; they may cancel for free (S3-05)."""
    from .messages import no_rider_text

    no_rider_text(order_id)


@shared_task
def order_placed_text(order_id: int) -> None:
    """C4: the order details text with the tracking link."""
    from .messages import placed_text

    placed_text(order_id)


@shared_task
def rider_assigned_text(order_id: int) -> None:
    """C5: tell the customer who is bringing the order."""
    from .messages import rider_text

    rider_text(order_id)


@shared_task
def online_payment_checks() -> dict:
    """Every few minutes (P1): cancel unpaid online orders, alert admins about
    unconfirmed payments, pause shops with overdue refunds."""
    from .payments import cancel_unpaid, check_refunds, check_unconfirmed

    return {
        "cancelled": cancel_unpaid(),
        "unconfirmed": check_unconfirmed(),
        "paused": check_refunds(),
    }
