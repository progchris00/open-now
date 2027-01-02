"""Unusual orders are flagged for the shop (S3-02.1, changed by C3).

An order is unusual when, at placing:
- one line has at least unusual_item_quantity of an item, or
- it is at least the customer's unusual_orders_per_hour-th order in the
  past hour.
Since C3 every order is confirmed with an SMS code (test_order_code.py), so
the unusual rules no longer block accepting: they only mark the order on the
shop's board ("Unusual: call the customer if unsure"). Every number comes
from the settings.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone


@pytest.fixture
def rules(set_settings):
    set_settings(unusual_item_quantity=10, unusual_orders_per_hour=3)


@pytest.fixture
def candy(shop):
    from catalog.tests.factories import make_product

    return make_product(shop, "Candy", "5.00")


def test_flag_rules(rules, place, customer, candy) -> None:
    from orders.models import Order
    from orders.services import CartLine

    normal, _ = place()
    assert normal.unusual is False
    Order.objects.filter(pk=normal.pk).update(status=Order.Status.CANCELLED)

    many, _ = place(lines=[CartLine(product_id=candy.pk, quantity=10)])
    assert many.unusual is True
    Order.objects.filter(pk=many.pk).update(status=Order.Status.CANCELLED)

    third, _ = place()
    assert third.unusual is True


def test_orders_from_earlier_do_not_count(rules, place) -> None:
    from orders.models import Order

    for _ in range(2):
        order, _ = place()
        Order.objects.filter(pk=order.pk).update(
            status=Order.Status.CANCELLED,
            created_at=timezone.now() - timedelta(hours=2),
        )

    order, _ = place()
    assert order.unusual is False


def test_unusual_no_longer_blocks_accepting(rules, place, candy, merchant) -> None:
    from orders.services import CartLine
    from orders.transitions import transition

    order, _ = place(lines=[CartLine(product_id=candy.pk, quantity=12)])
    assert order.unusual is True

    order, changed = transition(order_id=order.pk, to="accepted", by=merchant)
    assert changed and order.status == "accepted"


def test_the_board_shows_the_flag(rules, place, candy, api, merchant) -> None:
    from orders.services import CartLine

    order, _ = place(lines=[CartLine(product_id=candy.pk, quantity=12)])

    row = next(
        r
        for r in api(merchant).get("/api/merchant/orders").json()
        if r["id"] == order.pk
    )
    assert row["unusual"] is True
