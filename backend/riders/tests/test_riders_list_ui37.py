"""UI37-2: the Riders list shows who's working and who needs attention:
last seen, deliveries today, 30-day rating, and two flags the server works
out: cash_high (cash on hand at or over rider_cash_alert; 0 turns it off)
and not_seen (approved, no location in 7 days)."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from catalog.tests.factories import make_shop
from ops.tests.test_ops import make_order
from riders.tests.test_rider_page_ui15 import admin, make_rider  # noqa: F401

URL = "/api/admin/riders"


def _row(client, rider) -> dict:
    return next(r for r in client.get(URL).json() if r["id"] == rider.pk)


def test_today_rating_and_last_seen(api, admin, area, food) -> None:  # noqa: F811
    from orders.models import Order
    from reviews.models import Review

    now = timezone.now()
    rider = make_rider(area, location_at=now - timedelta(hours=2))
    shop = make_shop(area, food)
    done = [make_order(shop, status="delivered", rider=rider) for _ in range(2)]
    make_order(shop, status="picked_up", rider=rider)
    old = make_order(shop, status="delivered", rider=rider)
    Order.objects.filter(pk=old.pk).update(created_at=now - timedelta(days=3))
    Review.objects.create(order=done[0], shop_rating=5, rider_rating=5)
    Review.objects.create(order=done[1], shop_rating=4, rider_rating=4)
    hidden = make_order(shop, status="delivered", rider=rider)
    Review.objects.create(order=hidden, shop_rating=1, rider_rating=1, hidden=True)
    row = _row(api(admin), rider)
    assert row["delivered_today"] == 3  # done x2 and hidden, not the old one
    assert row["rating"] == 4.5 and row["ratings"] == 2
    assert row["last_seen_at"] is not None
    assert row["not_seen"] is False


def test_no_ratings_and_never_seen(api, admin, area) -> None:  # noqa: F811
    rider = make_rider(area, location_at=None)
    row = _row(api(admin), rider)
    assert row["rating"] is None and row["ratings"] == 0
    assert row["last_seen_at"] is None
    assert row["not_seen"] is True


def test_not_seen_is_for_approved_riders_after_seven_days(
    api,
    admin,  # noqa: F811
    area,  # noqa: F811
) -> None:
    week = timezone.now() - timedelta(days=8)
    gone = make_rider(area, location_at=week)
    online = make_rider(area, online=True, location_at=None)
    paused = make_rider(area, status="paused", location_at=week)
    recent = make_rider(area, location_at=timezone.now() - timedelta(days=6))
    client = api(admin)
    assert _row(client, gone)["not_seen"] is True
    assert _row(client, paused)["not_seen"] is False
    assert _row(client, recent)["not_seen"] is False
    assert _row(client, online)["not_seen"] is False


def test_cash_high_follows_the_setting(api, admin, area, set_settings) -> None:  # noqa: F811
    low = make_rider(area, cash_on_hand=Decimal("2999.99"))
    high = make_rider(area, cash_on_hand=Decimal("3000"))
    client = api(admin)
    assert _row(client, low)["cash_high"] is False
    assert _row(client, high)["cash_high"] is True
    set_settings(rider_cash_alert=0)
    assert _row(client, high)["cash_high"] is False


def test_one_query_set_for_many_riders(api, admin, area, food) -> None:  # noqa: F811
    shop = make_shop(area, food)
    for _ in range(20):
        rider = make_rider(area)
        make_order(shop, status="delivered", rider=rider)
    client = api(admin)
    client.get(URL)
    with CaptureQueriesContext(connection) as queries:
        assert client.get(URL).status_code == 200
    assert len(queries) <= 8, [q["sql"][:80] for q in queries]


def test_setting_is_in_delivery_and_riders() -> None:
    from settings_store.registry import SETTINGS

    spec = SETTINGS["rider_cash_alert"]
    assert spec.group == "delivery" and spec.min == 0
