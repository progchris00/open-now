"""UI10-6: how long orders wait for a rider, and order to door, per area."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from .conftest import make_shop, make_user
from .test_ops import make_order

URL = "/api/admin/area-waits"


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache

    cache.clear()
    return make_user("admin")


def timed(shop, minutes_to_rider: int, minutes_to_door: int | None = None):
    from orders.models import OrderStatusHistory

    order = make_order(shop, status="delivered" if minutes_to_door else "with_rider")
    start = timezone.now() - timedelta(minutes=90)
    rows = [("ready", 10), ("with_rider", 10 + minutes_to_rider)]
    if minutes_to_door:
        rows.append(("delivered", minutes_to_door))
    OrderStatusHistory.objects.filter(order=order).delete()
    OrderStatusHistory.objects.create(order=order, status="new")
    OrderStatusHistory.objects.filter(order=order, status="new").update(
        changed_at=start
    )
    for status, after in rows:
        row = OrderStatusHistory.objects.create(order=order, status=status)
        OrderStatusHistory.objects.filter(pk=row.pk).update(
            changed_at=start + timedelta(minutes=after)
        )
    return order


def test_median_and_p90_per_area_slowest_first(api, admin, area, food) -> None:
    from catalog.tests.factories import make_area

    slow_area = make_area(name="Slowtown")
    fast = make_shop(area, food, name="Fast")
    slow = make_shop(slow_area, food, name="Slow")
    for m in (2, 4, 6):
        timed(fast, m, 40)
    for m in (20, 30, 40):
        timed(slow, m, 70)

    rows = api(admin).get(URL, {"period": "today"}).json()
    names = [r["area"] for r in rows]
    assert names.index("Slowtown") < names.index(area.name)
    first = rows[0]
    assert first["area"] == "Slowtown" and first["orders"] == 3
    assert first["rider_wait_median"] == 30
    assert first["rider_wait_p90"] >= 38
    assert first["door_median"] == 70


def test_period_and_rules(api, admin) -> None:
    assert api(admin).get(URL, {"period": "7d"}).status_code == 200
    assert api(admin).get(URL, {"period": "year"}).status_code == 400
    assert api(make_user("customer")).get(URL).status_code == 403


def test_slowest_area_figure_in_stats(api, admin, area, food) -> None:
    timed(make_shop(area, food), 25, 60)
    body = api(admin).get("/api/admin/stats").json()
    assert body["slowest_area"] == area.name
    assert body["slowest_area_minutes"] == 25
