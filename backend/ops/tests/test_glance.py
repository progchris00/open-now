"""UI7-5: riders, customers who ordered and shops, bucketed by period."""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order

MANILA = ZoneInfo("Asia/Manila")


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache

    cache.clear()  # the glance is cached for 60 s
    return make_user("admin")


def test_buckets_cover_each_period_and_end_now() -> None:
    from ops.glance import PERIODS, buckets

    now = datetime(2026, 12, 10, 14, 14, tzinfo=MANILA)
    for period, count in [("hour", 24), ("day", 30), ("week", 12), ("month", 12)]:
        edges = buckets(period, now)
        assert len(edges) == count + 1 == PERIODS[period] + 1
        assert edges[-1] == now
        assert all(a < b for a, b in zip(edges, edges[1:], strict=False))
    days = buckets("day", now)
    # Day buckets start at Manila midnight.
    assert days[-2] == datetime(2026, 12, 10, tzinfo=MANILA)
    months = buckets("month", now)
    assert months[-2] == datetime(2026, 12, 1, tzinfo=MANILA)
    assert months[0] == datetime(2026, 1, 1, tzinfo=MANILA)
    weeks = buckets("week", now)
    assert weeks[-2].weekday() == 0 and weeks[-2].hour == 0


def test_glance_counts_and_series(api, admin, area, food) -> None:
    from riders.models import Rider

    shop = make_shop(area, food, name="Kape")
    make_order(shop)
    make_order(shop)
    Rider.objects.create(user=make_user("rider"), area=area, status="approved")

    body = api(admin).get("/api/admin/glance", {"period": "day"}).json()
    assert body["period"] == "day"
    assert len(body["labels"]) == 30
    for key in ("riders", "customers", "shops"):
        assert len(body[key]) == 30
    assert body["riders"][-1] >= 1
    assert body["shops"][-1] >= 1
    assert body["customers"][-1] >= 1
    assert body["customers_total"] >= body["customers"][-1]
    assert body["as_of"]


def test_glance_rejects_a_bad_period_and_is_admin_only(api, admin) -> None:
    assert api(admin).get("/api/admin/glance", {"period": "year"}).status_code == 400
    assert api(make_user("customer")).get("/api/admin/glance").status_code == 403
