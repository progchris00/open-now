"""A4: the admin sets the delivery fee per area.

- An area may override delivery_base_fee and delivery_per_km and set a
  minimum fee; empty uses the global settings.
- delivery_fee_round_to (pesos; 0 = off) rounds the fee UP, so riders don't
  carry centavos.
- Placing an order with expected_total that differs from the server's total
  answers 409 total_changed (a fee changed between the quote and the order).
"""

from __future__ import annotations

from decimal import Decimal
from uuid import uuid4

import pytest

from pricing.delivery_fee import fee_for_area

QUOTE_URL = "/api/orders/quote"


@pytest.fixture
def area(shop):
    return shop.area


def test_global_settings_without_an_override(area, set_settings) -> None:
    set_settings(delivery_base_fee=39, delivery_per_km=8, delivery_fee_round_to=0)
    assert fee_for_area(area, Decimal("2.5")) == Decimal("59.00")


def test_area_override_and_minimum(area, set_settings) -> None:
    set_settings(delivery_fee_round_to=0)
    area.delivery_base_fee = Decimal("20")
    area.delivery_per_km = Decimal("10")
    area.delivery_min_fee = Decimal("45")
    area.save()

    assert fee_for_area(area, Decimal("1")) == Decimal("45.00")
    assert fee_for_area(area, Decimal("3")) == Decimal("50.00")


def test_round_up_to_the_peso(area, set_settings) -> None:
    set_settings(delivery_base_fee=39, delivery_per_km=8, delivery_fee_round_to=1)
    assert fee_for_area(area, Decimal("1.234")) == Decimal("49.00")
    set_settings(delivery_fee_round_to=5)
    assert fee_for_area(area, Decimal("1.234")) == Decimal("50.00")


def test_quote_uses_the_area_fee(api, menu, area, set_settings) -> None:
    set_settings(delivery_fee_round_to=0)
    area.delivery_base_fee = Decimal("15")
    area.delivery_per_km = Decimal("0")
    area.save()
    location = menu["adobo"].shop.location
    reply = api().post(
        QUOTE_URL,
        {
            "lines": [{"product_id": menu["adobo"].pk, "quantity": 1}],
            "pin": {"lat": location.y, "lng": location.x},
        },
        format="json",
    )
    assert reply.json()["delivery_fee"] == "15.00"


def test_a_changed_total_is_refused(api, menu, set_settings) -> None:
    from catalog.tests.factories import make_user

    location = menu["adobo"].shop.location
    body = {
        "lines": [{"product_id": menu["adobo"].pk, "quantity": 1}],
        "pin": {"lat": location.y, "lng": location.x},
        "name": "Juan",
        "barangay": "Poblacion",
        "street": "Rizal St.",
        "landmark": "Blue gate",
        "bill": "1000.00",
        "senior_pwd": False,
        "expected_total": "1.00",
    }
    reply = api(make_user("customer")).post(
        "/api/orders", body, format="json", HTTP_IDEMPOTENCY_KEY=uuid4().hex
    )
    assert reply.status_code == 409, reply.content
    assert reply.json()["field"] == "total_changed"


def test_admin_sets_area_fees(api, area, set_settings) -> None:
    from catalog.tests.factories import make_user

    reply = api(make_user("admin")).patch(
        f"/api/admin/areas/{area.pk}",
        {
            "delivery_base_fee": "25.00",
            "delivery_per_km": "7.50",
            "delivery_min_fee": "35",
        },
        format="json",
    )
    assert reply.status_code == 200, reply.content
    area.refresh_from_db()
    assert area.delivery_per_km == Decimal("7.50")
    assert reply.json()["delivery_min_fee"] == "35.00"
