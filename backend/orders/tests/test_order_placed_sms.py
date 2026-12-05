"""Order details text with the tracking link (C4).

Once the customer confirms the order (C3), their number gets one text
(event key order:<id>:placed) with the shop, name, items, total, bill and
change, the address and SITE_URL/orders/<id>. It stays within
PLACED_SMS_MAX characters: a long item list is shortened ("and 3 more").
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
def order(new_order):
    from orders.models import Order

    Order.objects.filter(pk=new_order.pk).update(
        customer_mobile="+639171234567",
        customer_name="Juan dela Cruz",
        street="12 Rizal St.",
        barangay="Poblacion",
        landmark="Blue gate",
    )
    new_order.refresh_from_db()
    return new_order


def test_the_text_has_the_details_and_the_link(order, texts) -> None:
    from django.test import override_settings

    from orders.messages import placed_text

    with override_settings(SITE_URL="https://openow.online"):
        placed_text(order.pk)

    assert len(texts) == 1
    text = texts[0]
    assert text["to"] == "+639171234567"
    assert text["event_key"] == f"order:{order.pk}:placed"
    message = text["message"]
    for part in (
        f"…{order.pk % 10000:04d}",
        order.shop.name,
        "Juan dela Cruz",
        "1× Chicken adobo",
        "3× Garlic rice",
        f"₱{order.total:,.2f}",
        f"₱{order.bill:,.2f}",
        f"₱{order.change:,.2f}",
        "12 Rizal St., Poblacion (Blue gate)",
        f"https://openow.online/orders/{order.pk}",
    ):
        assert part in message, part


def test_a_long_item_list_is_shortened(order, texts, shop) -> None:
    from catalog.tests.factories import make_product
    from orders.messages import PLACED_SMS_MAX, placed_text
    from orders.models import OrderItem

    for n in range(12):
        product = make_product(shop, f"Very long product name number {n}", "10.00")
        OrderItem.objects.create(
            order=order,
            product=product,
            name=product.name,
            unit_price=Decimal("10"),
            quantity=1,
            line_total=Decimal("10"),
        )

    placed_text(order.pk)

    message = texts[0]["message"]
    assert len(message) <= PLACED_SMS_MAX
    assert "more" in message
    assert f"/orders/{order.pk}" in message


def test_confirming_sends_it(order, monkeypatch) -> None:
    from orders import services, tasks

    seen = []
    monkeypatch.setattr(tasks.accept_timer_expired, "apply_async", lambda **kw: None)
    monkeypatch.setattr(tasks.new_order_alert, "delay", lambda *a: None)
    monkeypatch.setattr(tasks.order_placed_text, "delay", lambda pk: seen.append(pk))
    from shops import services as shop_services

    monkeypatch.setattr(shop_services, "schedule_first_order_check", lambda pk: None)

    services.start_accept_timer(order.pk)

    assert seen == [order.pk]


def test_no_number_no_text(new_order, texts) -> None:
    from orders.messages import placed_text

    placed_text(new_order.pk)

    assert texts == []


def test_site_url_is_a_setting() -> None:
    from django.conf import settings

    assert settings.SITE_URL.startswith("http")
