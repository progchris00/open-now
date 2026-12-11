"""UI15-7: the Riders page and each rider's page."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def make_rider(area, **extra):
    from riders.models import Rider

    values = {"status": "approved", "name": "Juan", **extra}
    return Rider.objects.create(user=make_user("rider"), area=area, **values)


def test_list_filters_and_place(api, admin, area) -> None:
    from places.models import Barangay

    place = Barangay.objects.get(name="Andagaw", city__name="Kalibo")
    here = make_rider(area, place=place)
    paused = make_rider(area, status="paused")
    client = api(admin)
    row = next(r for r in client.get("/api/admin/riders").json() if r["id"] == here.pk)
    assert row["place_label"] == "Andagaw, Kalibo, Aklan"
    ids = lambda **q: {r["id"] for r in client.get("/api/admin/riders", q).json()}  # noqa: E731
    assert here.pk in ids(city=place.city_id) and paused.pk not in ids(
        city=place.city_id
    )
    assert paused.pk in ids(status="paused")
    assert here.pk in ids(area=area.pk)


def test_detail_and_overview(api, admin, area, food) -> None:
    from orders.models import Order

    rider = make_rider(area)
    shop = make_shop(area, food)
    today = make_order(shop, status="delivered", rider=rider)
    old = make_order(shop, status="delivered", rider=rider)
    Order.objects.filter(pk=old.pk).update(
        created_at=timezone.now() - timedelta(days=40)
    )
    client = api(admin)
    detail = client.get(f"/api/admin/riders/{rider.pk}").json()
    assert detail["name"] == "Juan" and "location_at" in detail
    data = client.get(
        f"/api/admin/riders/{rider.pk}/overview", {"periods": "today,last_30"}
    ).json()
    periods = {p["key"]: p for p in data["periods"]}
    assert periods["today"]["deliveries"] == 1
    assert periods["today"]["earnings"] == str(today.delivery_fee)
    assert periods["last_30"]["previous_earnings"] == str(old.delivery_fee)
    assert data["cash_on_hand"] == "0.00"
    deliveries = client.get(f"/api/admin/riders/{rider.pk}/deliveries").json()
    assert {d["id"] for d in deliveries} == {today.pk, old.pk}


def test_rider_page_preference(api, admin) -> None:
    client = api(admin)
    url = "/api/admin/preferences/rider-page"
    assert client.get(url).json() == {
        "figures": ["deliveries", "earnings", "avg_fee", "offer_acceptance"],
        "periods": ["yesterday", "week", "month"],
    }
    body = {"figures": ["earnings"], "periods": ["last_30"]}
    assert client.put(url, body, format="json").status_code == 200
    assert client.get(url).json() == body
