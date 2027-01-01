"""UI5-1: the live map, the daily report and its CSV, Map/Call on Today's shops."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.contrib.gis.geos import Point
from django.utils import timezone

from .conftest import make_shop, make_user
from .test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_live_map_rounds_drop_offs_and_hides_stale_riders(
    api, admin, area, food
) -> None:
    from riders.models import Rider

    shop = make_shop(area, food)
    order = make_order(
        shop, status="preparing", pin=Point(122.367891, 11.701234, srid=4326)
    )
    make_order(shop, status="delivered")
    fresh = Rider.objects.create(
        user=make_user("rider"),
        area=area,
        name="Ana",
        status="approved",
        online=True,
        location=Point(122.36, 11.7, srid=4326),
        location_at=timezone.now(),
    )
    Rider.objects.create(  # stale: seen 30 minutes ago
        user=make_user("rider"),
        area=area,
        status="approved",
        online=True,
        location=Point(122.37, 11.71, srid=4326),
        location_at=timezone.now() - timedelta(minutes=30),
    )

    body = api(admin).get("/api/admin/live-map").json()
    row = next(o for o in body["orders"] if o["id"] == order.pk)
    assert (row["drop_lat"], row["drop_lng"]) == (11.701, 122.368)
    assert row["has_rider"] is False
    assert all(o["status"] != "delivered" for o in body["orders"])
    assert [r["id"] for r in body["riders"]] == [fresh.pk]
    assert body["riders_online"] == 2


def test_live_map_is_admin_only(api) -> None:
    assert api(make_user("customer")).get("/api/admin/live-map").status_code == 403


def test_daily_rows_fill_every_day_and_export_csv(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    make_order(shop, status="delivered")
    make_order(shop, status="cancelled")
    today = timezone.localdate()
    start = today - timedelta(days=2)
    q = f"start={start}&end={today}&area={area.pk}"

    rows = api(admin).get(f"/api/admin/reports/daily?{q}").json()
    assert [r["day"] for r in rows] == [
        str(start + timedelta(days=i)) for i in range(3)
    ]
    assert rows[-1] == {
        "day": str(today),
        "orders": 2,
        "delivered": 1,
        "cancelled": 1,
        "sales": "145.00",
    }
    assert rows[0]["orders"] == 0

    reply = api(admin).get(f"/api/admin/reports/daily.csv?{q}")
    assert reply.status_code == 200
    assert reply["Content-Type"].startswith("text/csv")
    lines = reply.content.decode().strip().splitlines()
    assert lines[0] == "day,orders,delivered,cancelled,sales"
    assert lines[-1] == f"{today},2,1,1,145.00"


def test_daily_rejects_long_or_backwards_ranges(api, admin) -> None:
    client = api(admin)
    assert (
        client.get(
            "/api/admin/reports/daily?start=2026-01-02&end=2026-01-01"
        ).status_code
        == 400
    )
    assert (
        client.get(
            "/api/admin/reports/daily?start=2024-01-01&end=2026-01-01"
        ).status_code
        == 400
    )


def test_shops_today_has_map_and_phone(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    row = next(
        r
        for r in api(admin).get(f"/api/admin/shops-today?area={area.pk}").json()
        if r["id"] == shop.pk
    )
    assert row["lat"] == shop.location.y and row["lng"] == shop.location.x
    assert row["phone"] == shop.owner.account.mobile


def test_live_map_marks_riders_on_a_delivery_as_busy(api, admin, area, food) -> None:
    """UI84-9c: a rider with an open order is busy; one with only done orders is free."""
    from riders.models import Rider

    shop = make_shop(area, food)
    here = {"location": Point(122.36, 11.7, srid=4326), "location_at": timezone.now()}
    busy = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", online=True, **here
    )
    free = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", online=True, **here
    )
    open_order = make_order(shop, status="picked_up")
    open_order.rider = busy
    open_order.save(update_fields=["rider"])
    done = make_order(shop, status="delivered")
    done.rider = free
    done.save(update_fields=["rider"])

    body = api(admin).get("/api/admin/live-map").json()
    by_id = {r["id"]: r["busy"] for r in body["riders"]}
    assert by_id == {busy.pk: True, free.pk: False}
