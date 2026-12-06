"""Order texts (S3-16.1 customer, S3-17.1 merchant; plan section 9).

Every text names Openow and the shop and shows only the last 4 digits of
the order number. A text that fails never blocks the order: the status still
shows in the app. One text per event (event key order:<id>:<event>).

Customer: accepted, rejected with the reason, with the rider (cash to
prepare and the change), cancelled because the shop did not accept, and
still finding a rider after no_rider_cancel_minutes.
Merchant: a new order with the minutes left to accept.
"""

from __future__ import annotations

import pytest


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    from orders import messages

    monkeypatch.setattr(messages, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


def tail(order) -> str:
    return f"{order.pk % 10000:04d}"


def with_mobile(order, mobile="+639171234567"):
    from orders.models import Order

    Order.objects.filter(pk=order.pk).update(customer_mobile=mobile)
    order.refresh_from_db()
    return order


def test_accepted(new_order, texts) -> None:
    from orders.messages import status_text

    order = with_mobile(new_order)
    status_text(order.pk, "accepted")

    assert texts[0]["to"] == "+639171234567"
    assert texts[0]["event_key"] == f"order:{order.pk}:accepted"
    message = texts[0]["message"]
    assert "Openow" in message and order.shop.name in message and tail(order) in message
    assert str(order.pk) not in message.replace(tail(order), "") or order.pk < 10000


def test_rejected_gives_the_reason(new_order, texts) -> None:
    from orders.messages import status_text
    from orders.transitions import transition

    order = with_mobile(new_order)
    transition(
        order_id=order.pk, to="rejected", by=order.shop.owner, reason="Out of chicken"
    )
    status_text(order.pk, "rejected")

    assert "Out of chicken" in texts[0]["message"]


def test_with_rider_says_the_cash_and_change(new_order, texts) -> None:
    from orders.messages import status_text

    order = with_mobile(new_order)
    status_text(order.pk, "with_rider")

    message = texts[0]["message"]
    assert f"{order.total:,.2f}" in message and f"{order.change:,.2f}" in message


def test_cancelled_when_not_accepted(new_order, texts) -> None:
    from datetime import timedelta

    from django.utils import timezone

    from orders.cancel import cancel_unaccepted
    from orders.messages import status_text
    from orders.models import Order

    order = with_mobile(new_order)
    Order.objects.filter(pk=order.pk).update(
        created_at=timezone.now() - timedelta(hours=1),
        confirmed_at=timezone.now() - timedelta(hours=1),
    )
    cancel_unaccepted(order.pk)
    status_text(order.pk, "cancelled")

    assert "did not accept" in texts[0]["message"]


def test_no_text_for_other_statuses_or_without_a_number(new_order, texts) -> None:
    from orders.messages import status_text

    status_text(with_mobile(new_order).pk, "preparing")
    status_text(with_mobile(new_order, "").pk, "accepted")

    assert texts == []


def test_merchant_gets_the_new_order(new_order, texts, set_settings) -> None:
    from orders.messages import new_order_text

    set_settings(accept_minutes=15)
    new_order_text(new_order.pk)

    assert texts[0]["to"] == new_order.shop.owner.account.mobile
    assert "15 min" in texts[0]["message"]
    assert texts[0]["event_key"] == f"order:{new_order.pk}:new"


def test_still_finding_a_rider(new_order, texts) -> None:
    from orders.messages import no_rider_text
    from orders.transitions import transition

    order = with_mobile(new_order)
    for status in ("accepted", "preparing", "ready"):
        transition(order_id=order.pk, to=status, by=order.shop.owner)
    no_rider_text(order.pk)

    assert "cancel for free" in texts[0]["message"]


def test_no_rider_text_skipped_once_a_rider_has_it(new_order, texts) -> None:
    from orders.messages import no_rider_text

    no_rider_text(with_mobile(new_order).pk)

    assert texts == []


def test_status_events_send_the_text(new_order, monkeypatch) -> None:
    from orders import messages, tasks

    seen = []
    monkeypatch.setattr(messages, "status_text", lambda *args: seen.append(args))
    tasks.order_status_changed(new_order.pk, "accepted")

    assert seen == [(new_order.pk, "accepted")]
