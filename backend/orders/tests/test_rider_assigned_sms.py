"""Text the customer when a rider takes the order (C5).

On assignment (the rider accepts the offer, or an admin assigns): the
rider's name and number, the fee breakdown (items + delivery with its km +
service fee - discount = total), the cash to prepare and the change, and the
tracking link. One text per rider (event key order:<id>:rider:<rider id>),
so a reassignment sends a new one.
"""

from __future__ import annotations

from decimal import Decimal

import pytest


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    from orders import messages

    monkeypatch.setattr(messages, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


@pytest.fixture
def rider(shop):
    from django.contrib.gis.geos import Point

    from catalog.tests.factories import make_user
    from riders.models import Rider

    def make(name="Pedro Penduko"):
        return Rider.objects.create(
            user=make_user("rider"),
            area=shop.area,
            name=name,
            status="approved",
            online=True,
            cash_on_hand=Decimal("1000.00"),
            location=Point(shop.location.x, shop.location.y, srid=4326),
        )

    return make


@pytest.fixture
def ready(new_order, merchant):
    from orders.models import Order
    from orders.transitions import transition

    Order.objects.filter(pk=new_order.pk).update(customer_mobile="+639171234567")
    for status in ("accepted", "preparing", "ready"):
        transition(order_id=new_order.pk, to=status, by=merchant)
    return Order.objects.get(pk=new_order.pk)


def test_the_text_names_the_rider_and_breaks_down_the_total(
    ready, rider, texts
) -> None:
    from django.test import override_settings

    from orders.messages import rider_text
    from orders.models import Order

    pedro = rider()
    Order.objects.filter(pk=ready.pk).update(rider=pedro)
    order = Order.objects.get(pk=ready.pk)

    with override_settings(SITE_URL="https://openow.online"):
        rider_text(order.pk)

    assert len(texts) == 1
    text = texts[0]
    assert text["to"] == "+639171234567"
    assert text["event_key"] == f"order:{order.pk}:rider:{pedro.pk}"
    message = text["message"]
    for part in (
        "Pedro Penduko",
        pedro.user.account.mobile,
        f"…{order.pk % 10000:04d}",
        f"Items ₱{order.items_total:,.2f}",
        f"delivery ₱{order.delivery_fee:,.2f} ({order.delivery_km:.1f} km)",
        f"service fee ₱{order.service_fee:,.2f}",
        f"discount ₱{order.discount:,.2f}",
        f"total ₱{order.total:,.2f}",
        f"Prepare ₱{order.bill:,.2f}; change ₱{order.change:,.2f}",
        f"https://openow.online/orders/{order.pk}",
    ):
        assert part in message, part


def test_placing_keeps_the_distance(new_order) -> None:
    assert new_order.delivery_km is not None
    assert new_order.delivery_km > 0


def test_assigning_sends_it_once_per_rider(ready, rider, monkeypatch) -> None:
    from django.test import TestCase

    from catalog.tests.factories import make_user
    from orders import tasks
    from riders.dispatch import assign_rider

    queued = []
    monkeypatch.setattr(tasks.rider_assigned_text, "delay", queued.append)

    with TestCase.captureOnCommitCallbacks(execute=True):
        assign_rider(ready.pk, rider(), by=make_user("admin"))

    assert queued == [ready.pk]


def test_a_new_rider_gets_a_new_text(ready, rider, texts) -> None:
    from orders.messages import rider_text
    from orders.models import Order

    first, second = rider("Pedro Penduko"), rider("Maria Clara")
    Order.objects.filter(pk=ready.pk).update(rider=first)
    rider_text(ready.pk)
    Order.objects.filter(pk=ready.pk).update(rider=second)
    rider_text(ready.pk)

    keys = [t["event_key"] for t in texts]
    assert keys == [
        f"order:{ready.pk}:rider:{first.pk}",
        f"order:{ready.pk}:rider:{second.pk}",
    ]
    assert "Maria Clara" in texts[1]["message"]


def test_no_rider_or_no_number_no_text(ready, texts) -> None:
    from orders.messages import rider_text

    rider_text(ready.pk)

    assert texts == []
