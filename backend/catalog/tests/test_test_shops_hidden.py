"""Shops of the e2e/load test numbers stay out of customer lists (F2).

Playwright and k6 create shops owned by +63999 numbers. Customers never see
them in the area list or search, unless E2E_SHOW_TEST_SHOPS is on. Opening a
shop by id still works (the tests go straight to their shop).
"""

from __future__ import annotations

import pytest
from django.test import override_settings

from .factories import make_area, make_product, make_shop, make_user


@pytest.fixture
def town(set_settings):
    return make_area()


def owned_by(mobile: str):
    user = make_user("merchant")
    user.account.mobile = mobile
    user.account.save(update_fields=["mobile"])
    return user


@pytest.fixture
def shops(town):
    real = make_shop(town, name="Real Pancit House")
    test = make_shop(town, name="E2E Pancit Kitchen", owner=owned_by("+639991234567"))
    make_product(real, "Pancit canton")
    make_product(test, "Pancit bihon")
    return real, test


def names(api, town, path="shops"):
    if path == "shops":
        return [
            s["name"] for s in api().get(f"/api/shops?area={town.pk}").json()["shops"]
        ]
    body = api().get(f"/api/search?area={town.pk}&q=pancit").json()
    return [s["name"] for s in body["shops"]] + [
        p["shop_name"] for p in body["products"]
    ]


def test_test_shops_are_hidden_from_lists_and_search(api, town, shops) -> None:
    assert names(api, town) == ["Real Pancit House"]
    assert "E2E Pancit Kitchen" not in names(api, town, "search")


def test_the_flag_shows_them(api, town, shops) -> None:
    with override_settings(E2E_SHOW_TEST_SHOPS=True):
        assert "E2E Pancit Kitchen" in names(api, town)


def test_a_test_shop_still_opens_by_id(api, town, shops) -> None:
    _, test = shops
    assert api().get(f"/api/shops/{test.pk}").status_code == 200
