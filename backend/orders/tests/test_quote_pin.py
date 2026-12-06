"""The checkout map (C1): the quote tells the pin picker where the shop is,
how far the pin is from it and whether that is beyond delivery_max_km (a
warning, the order can still be placed)."""

from __future__ import annotations

from decimal import Decimal

import pytest

QUOTE_URL = "/api/orders/quote"


@pytest.fixture
def quote(api, menu, set_settings):
    set_settings(delivery_max_km=10)

    def call(pin=None):
        body = {"lines": [{"product_id": menu["adobo"].pk, "quantity": 1}]}
        if pin:
            body["pin"] = pin
        reply = api().post(QUOTE_URL, body, format="json")
        assert reply.status_code == 200, reply.content
        return reply.json()

    return call


def test_the_quote_has_the_shop_location(quote, shop) -> None:
    body = quote()

    assert body["shop_location"] == {"lat": shop.location.y, "lng": shop.location.x}


def test_a_pin_on_the_shop_is_near(quote, shop) -> None:
    body = quote({"lat": shop.location.y, "lng": shop.location.x})

    assert Decimal(body["distance_km"]) == Decimal("0.00")
    assert body["far"] is False


def test_a_pin_far_away_is_flagged(quote, shop) -> None:
    # About 0.3 degrees north: more than 30 km.
    body = quote({"lat": shop.location.y + 0.3, "lng": shop.location.x})

    assert Decimal(body["distance_km"]) > Decimal("30")
    assert body["far"] is True


def test_the_limit_is_a_described_setting() -> None:
    from settings_store.descriptions import DESCRIPTIONS

    assert "delivery_max_km" in DESCRIPTIONS


def test_a_pin_beyond_the_limit_is_not_deliverable(quote, shop) -> None:
    """A3: delivery_max_km is now a limit, not a warning."""
    near = quote({"lat": shop.location.y, "lng": shop.location.x})
    far = quote({"lat": shop.location.y + 0.3, "lng": shop.location.x})

    assert near["deliverable"] is True
    assert far["deliverable"] is False
    assert "far" in far["undeliverable_reason"].lower()


def test_a_pin_outside_the_shops_area_is_not_deliverable(
    quote, shop, set_settings
) -> None:
    from catalog.models import Area

    Area.objects.filter(pk=shop.area_id).update(radius_km=2)
    set_settings(delivery_max_km=50)
    body = quote({"lat": shop.location.y + 0.05, "lng": shop.location.x})  # ~5.5 km

    assert body["deliverable"] is False
    assert "area" in body["undeliverable_reason"].lower()
