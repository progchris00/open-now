"""UI15-6: the Shops page and each shop's page (Overview, Menu, Check-ins)."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from .conftest import make_shop, make_user
from .test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def andagaw():
    from places.models import Barangay

    return Barangay.objects.get(name="Andagaw", city__name="Kalibo")


def test_list_filters_by_place_status_and_search(api, admin, area, food) -> None:
    from catalog.models import Shop

    here = make_shop(area, food, name="Kape Here")
    there = make_shop(area, food, name="Other", status="paused")
    Shop.objects.filter(pk=here.pk).update(place=andagaw())
    client = api(admin)
    row = next(r for r in client.get("/api/admin/shops").json() if r["id"] == here.pk)
    assert row["place_label"] == "Andagaw, Kalibo, Aklan" and row["category_name"]
    ids = lambda **q: {r["id"] for r in client.get("/api/admin/shops", q).json()}  # noqa: E731
    assert here.pk in ids(city=andagaw().city_id) and there.pk not in ids(
        city=andagaw().city_id
    )
    assert ids(status="paused") >= {there.pk} and here.pk not in ids(status="paused")
    assert ids(q="kape here") == {here.pk}
    assert here.pk in ids(area=area.pk)


def test_detail(api, admin, area, food) -> None:
    shop = make_shop(area, food, name="Kape")
    data = api(admin).get(f"/api/admin/shops/{shop.pk}").json()
    assert data["name"] == "Kape" and data["area_name"] == area.name
    assert len(data["hours"]) == 7
    assert api(admin).get("/api/admin/shops/999999").status_code == 404


def test_overview_compares_with_the_period_before(api, admin, area, food) -> None:
    from orders.models import Order

    shop = make_shop(area, food)
    now = timezone.now()
    today = make_order(shop, status="delivered")
    last_month = make_order(shop, status="delivered")
    Order.objects.filter(pk=last_month.pk).update(created_at=now - timedelta(days=40))
    make_order(shop, status="rejected")
    data = (
        api(admin)
        .get(f"/api/admin/shops/{shop.pk}/overview", {"periods": "today,last_30"})
        .json()
    )
    periods = {p["key"]: p for p in data["periods"]}
    assert periods["today"]["sales"] == str(today.items_total)
    assert periods["today"]["orders"] == 1
    assert periods["last_30"]["previous_sales"] == str(last_month.items_total)
    assert Decimal(periods["last_30"]["change"]) == 0
    assert data["acceptance_rate"] == 50  # 1 delivered of 2 answered in 30 days
    assert len(data["daily"]) == 30


def test_menu_and_checkins(api, admin, area, food) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn
    from catalog.tests.factories import make_product

    shop = make_shop(area, food)
    make_product(shop, name="Iced coffee")
    DailyCheckIn.objects.create(shop=shop, date=local_now().date(), answer="usual")
    client = api(admin)
    menu = client.get(f"/api/admin/shops/{shop.pk}/products").json()
    assert [p["name"] for p in menu] == ["Iced coffee"]
    days = client.get(f"/api/admin/shops/{shop.pk}/checkins").json()
    assert len(days) == 30 and days[-1]["answer"] == "usual"


def test_shop_page_preference(api, admin) -> None:
    client = api(admin)
    url = "/api/admin/preferences/shop-page"
    assert client.get(url).json() == {
        "figures": ["sales", "orders", "avg_order_value", "acceptance_rate"],
        "periods": ["yesterday", "week", "month"],
    }
    body = {"figures": ["orders"], "periods": ["today", "last_30"]}
    assert client.put(url, body, format="json").status_code == 200
    assert client.get(url).json() == body
    assert (
        client.put(
            url, {"figures": [], "periods": ["today"]}, format="json"
        ).status_code
        == 400
    )
