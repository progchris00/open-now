"""Placing an order needs the Turnstile token (S2-02.1), except a replay of
an order already placed with the same Idempotency-Key: the widget's token
is single-use, so a network retry must not be refused."""

from __future__ import annotations

from unittest.mock import patch
from uuid import uuid4

import pytest
from django.test import override_settings


@pytest.fixture
def buyer(set_settings):
    from catalog.tests.factories import make_user

    return make_user("customer")


def place(api, buyer, menu, key, token=None):
    headers = {"HTTP_IDEMPOTENCY_KEY": key}
    if token:
        headers["HTTP_X_TURNSTILE_TOKEN"] = token
    return api(buyer).post(
        "/api/orders",
        {
            "lines": [{"product_id": menu["adobo"].pk, "quantity": 1}],
            "bill": "1000.00",
            "payment_method": "cod",
            "name": "Juan dela Cruz",
            "barangay": "Poblacion",
            "street": "12 Rizal St.",
            "landmark": "Blue gate",
            "pin": {
                "lat": menu["adobo"].shop.location.y,
                "lng": menu["adobo"].shop.location.x,
            },
        },
        format="json",
        **headers,
    )


@override_settings(TURNSTILE_SECRET_KEY="secret")
def test_an_order_needs_the_token(api, buyer, menu) -> None:
    response = place(api, buyer, menu, uuid4().hex)

    assert response.status_code == 400
    assert response.json()["code"] == "bot_check"


@override_settings(TURNSTILE_SECRET_KEY="secret")
def test_a_replay_with_the_same_key_skips_the_check(api, buyer, menu) -> None:
    key = uuid4().hex
    with patch("core.turnstile.verify", return_value=True):
        first = place(api, buyer, menu, key, "token")
    assert first.status_code == 201, first.content

    again = place(api, buyer, menu, key)

    assert again.status_code == 200
    assert again.json()["id"] == first.json()["id"]
