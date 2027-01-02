"""UI23-4: the Reports chart sections."""

from __future__ import annotations

from datetime import date, timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_ops import make_order

URL = "/api/admin/reports/charts"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def query(days=7, **extra):
    end = timezone.localdate()
    return {
        "start": (end - timedelta(days=days - 1)).isoformat(),
        "end": end.isoformat(),
        **extra,
    }


def test_every_section_answers_with_filled_periods(api, admin) -> None:
    from ops.report_charts import SECTIONS

    shop = make_shop(name="Chart UI23")
    make_order(shop, status="delivered")
    make_order(shop, status="cancelled")
    client = api(admin)
    for section in SECTIONS:
        reply = client.get(f"{URL}/{section}", query())
        assert reply.status_code == 200, section
        data = reply.json()
        assert data["bucket"] == "day"
        if "per_period" in data:
            assert len(data["per_period"]) == 7, section


def test_orders_and_overview_figures(api, admin) -> None:
    shop = make_shop(name="Count UI23")
    make_order(shop, status="delivered")
    make_order(shop, status="cancelled")
    client = api(admin)
    orders = client.get(f"{URL}/orders", query(days=1)).json()
    today = orders["per_period"][-1]
    assert today["delivered"] >= 1 and today["stopped"] >= 1
    assert sum(orders["by_hour"]) >= 2 and len(orders["heat"]) == 7
    overview = client.get(f"{URL}/overview", query(days=1, compare=1)).json()
    assert overview["totals"]["orders"] >= 2
    assert overview["previous"] is not None and "orders" in overview["previous"]
    assert client.get(f"{URL}/overview", query(days=1)).json()["previous"] is None


def test_long_ranges_group_by_week(set_settings) -> None:
    from ops.report_charts import bucket_of, keys

    start, end = date(2026, 1, 1), date(2026, 12, 13)
    assert bucket_of(start, end) == "week"
    weeks = keys(start, end, "week")
    assert all(day.weekday() == 0 for day in weeks) and len(weeks) <= 53


def test_bad_requests(api, admin) -> None:
    client = api(admin)
    assert client.get(f"{URL}/nope", query()).status_code == 404
    end = timezone.localdate()
    bad = {"start": end.isoformat(), "end": (end - timedelta(days=1)).isoformat()}
    assert client.get(f"{URL}/orders", bad).status_code == 400
    long = {"start": (end - timedelta(days=400)).isoformat(), "end": end.isoformat()}
    assert client.get(f"{URL}/orders", long).status_code == 400
    future = {"start": end.isoformat(), "end": (end + timedelta(days=2)).isoformat()}
    assert client.get(f"{URL}/orders", future).status_code == 400
    assert api(make_user("customer")).get(f"{URL}/orders", query()).status_code == 403
