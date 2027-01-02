"""UI8-1: one admin search over orders, shops, riders, customers and areas."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order

URL = "/api/admin/search"


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache

    cache.clear()
    return make_user("admin")


def test_finds_across_types_and_caps_each(api, admin, area, food) -> None:
    shop = make_shop(area, food, name="Kape ni Juan")
    for _ in range(7):
        make_shop(area, food, name="Kapehan")
    order = make_order(shop)

    body = api(admin).get(URL, {"q": "kape"}).json()
    groups = {g["type"]: g for g in body["groups"]}
    assert groups["shop"]["total"] == 8
    assert len(groups["shop"]["items"]) == 5
    assert groups["shop"]["items"][0]["href"].startswith("/admin/")

    by_id = api(admin).get(URL, {"q": f"#{order.pk}"}).json()
    orders = {g["type"]: g for g in by_id["groups"]}["order"]["items"]
    assert orders[0]["label"] == f"Order #{order.pk}"
    assert orders[0]["href"] == f"/admin/orders?open=order-{order.pk}"


def test_mobile_numbers_match_in_any_format(api, admin, area, food) -> None:
    order = make_order(make_shop(area, food))
    for q in ("09171234567", "9171234567", "+63 917 123 4567"):
        body = api(admin).get(URL, {"q": q}).json()
        found = [i["label"] for g in body["groups"] for i in g["items"]]
        assert f"Order #{order.pk}" in found, q


def test_types_limit_the_groups(api, admin, area, food) -> None:
    make_shop(area, food, name="Kape")
    body = api(admin).get(URL, {"q": "kape", "types": "area"}).json()
    assert [g["type"] for g in body["groups"]] == []


def test_short_queries_are_refused_and_admin_only(api, admin) -> None:
    assert api(admin).get(URL, {"q": "k"}).status_code == 400
    assert api(make_user("customer")).get(URL, {"q": "kape"}).status_code == 403


def test_rate_limited(api, admin) -> None:
    client = api(admin)
    codes = [client.get(URL, {"q": "zz"}).status_code for _ in range(31)]
    assert codes[-1] == 429 and 429 not in codes[:30]


def test_search_preference_defaults_and_saves(api, admin) -> None:
    client = api(admin)
    pref = "/api/admin/preferences/search"
    assert client.get(pref).json()["types"] == [
        "order",
        "shop",
        "rider",
        "customer",
        "area",
        "page",
        "setting",
    ]
    assert (
        client.put(pref, {"types": ["order", "page"]}, format="json").status_code == 200
    )
    assert client.get(pref).json()["types"] == ["order", "page"]
    assert client.put(pref, {"types": []}, format="json").status_code == 400
