"""The texts about an order (S3-16.1 customer, S3-17.1 merchant; plan 9).

Every text names Openow and the shop and shows only the last 4 digits of the
order number. One text per event (event key "order:<id>:<event>"); a text
that fails never blocks the order, whose status always shows in the app.
"""

from __future__ import annotations

from django.db import transaction

from settings_store.cache import get_setting

from .models import Order

CUSTOMER_TEMPLATE = "order_status"
MERCHANT_TEMPLATE = "shop_new_order"
NO_RIDER_TEMPLATE = "order_no_rider"
CHANGE_TEMPLATE = "order_change"


def queue_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template=template, message=message
        ),
        robust=True,
    )


def short_number(order: Order) -> str:
    return f"{order.pk % 10000:04d}"


def _latest_reason(order: Order) -> str:
    row = order.status_history.exclude(reason="").last()
    return row.reason if row else ""


def _customer_message(order: Order, status: str) -> str | None:
    head = f"Openow: your order …{short_number(order)} from {order.shop.name}"
    if status == Order.Status.ACCEPTED:
        return f"{head} was accepted. The shop is preparing it."
    if status == Order.Status.REJECTED:
        return f"{head} was not accepted: {_latest_reason(order)}"
    if status == Order.Status.WITH_RIDER:
        return (
            f"{head} is on the way. Prepare ₱{order.total:,.2f} in cash; "
            f"your change from ₱{order.bill:,.2f} is ₱{order.change:,.2f}."
        )
    if status == Order.Status.CANCELLED:
        reason = _latest_reason(order)
        if "did not accept" in reason:
            return f"{head} was cancelled: the shop did not accept it in time."
        return f"{head} was cancelled."
    return None


def status_text(order_id: int, status: str) -> None:
    """Text the customer about a status change, when there is one to send."""
    order = Order.objects.select_related("shop").filter(pk=order_id).first()
    if order is None or not order.customer_mobile:
        return
    message = _customer_message(order, status)
    if message is None:
        return
    queue_sms(
        to=order.customer_mobile,
        message=message,
        event_key=f"order:{order.pk}:{status}",
        template=CUSTOMER_TEMPLATE,
    )


def new_order_text(order_id: int) -> None:
    """Text the shop about a new order with the time left to accept."""
    order = Order.objects.select_related("shop__owner__account").get(pk=order_id)
    minutes = int(get_setting("accept_minutes"))
    queue_sms(
        to=order.shop.owner.account.mobile,
        message=(
            f"Openow: new order …{short_number(order)} for {order.shop.name}, "
            f"₱{order.items_total:,.2f} of items. Accept within {minutes} min."
        ),
        event_key=f"order:{order.pk}:new",
        template=MERCHANT_TEMPLATE,
    )


def no_rider_text(order_id: int) -> None:
    """Still Ready with no rider: tell the customer they may cancel free."""
    order = Order.objects.select_related("shop").filter(pk=order_id).first()
    if (
        order is None
        or order.status != Order.Status.READY
        or order.rider_id is not None
        or not order.customer_mobile
    ):
        return
    queue_sms(
        to=order.customer_mobile,
        message=(
            f"Openow: we are still finding a rider for your order …"
            f"{short_number(order)} from {order.shop.name}. You can cancel for "
            "free in the app."
        ),
        event_key=f"order:{order.pk}:no_rider",
        template=NO_RIDER_TEMPLATE,
    )


def change_text(order: Order, change) -> None:
    """An item ran out: ask the customer to answer in the app (S3-03.1)."""
    if not order.customer_mobile:
        return
    offer = (
        f"; they offer {change.replacement.name} instead" if change.replacement else ""
    )
    queue_sms(
        to=order.customer_mobile,
        message=(
            f"Openow: {order.shop.name} is out of {change.item_name} for your order "
            f"…{short_number(order)}{offer}. Open the app to approve or decline."
        ),
        event_key=f"order:{order.pk}:change:{change.pk}",
        template=CHANGE_TEMPLATE,
    )
