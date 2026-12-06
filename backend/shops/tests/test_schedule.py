"""M7: the weekly schedule.

- Split hours: each day may have a second range (opens2/closes2), e.g.
  06:00-10:00 and 16:00-21:00. The second range starts after the first ends;
  only the last range may run past midnight.
- Planned closures: GET/POST /api/merchant/closures {dates, reason, message}
  closes the shop on future dates (reusing the check-in closure);
  DELETE /api/merchant/closures/{date} reopens one. Managers and owners.
- The customer shop page shows the week and upcoming closures.
"""

from __future__ import annotations

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
from django.utils import timezone

from .conftest import make_shop, make_user

HOURS = "/api/merchant/hours"
CLOSURES = "/api/merchant/closures"
MANILA = ZoneInfo("Asia/Manila")


@pytest.fixture
def merchant(set_settings):
    return make_user("merchant")


@pytest.fixture
def shop(merchant, area, food):
    return make_shop(area, food, owner=merchant)


def split_week(**day0):
    days = []
    for day in range(7):
        row = {
            "day": day,
            "opens": "06:00",
            "closes": "10:00",
            "opens2": "16:00",
            "closes2": "21:00",
            "closed": False,
        }
        if day == 0:
            row.update(day0)
        days.append(row)
    return {"days": days, "uses_own_rider": False}


def manila(hour: int, minute: int = 0) -> datetime:
    """A Monday at the given Manila time."""
    return datetime(2026, 12, 7, hour, minute, tzinfo=MANILA)


def test_split_hours_are_saved_and_read(api, merchant, shop) -> None:
    reply = api(merchant).put(HOURS, split_week(), format="json")
    assert reply.status_code == 200, reply.content
    monday = api(merchant).get(HOURS).json()["days"][0]
    assert (monday["opens2"], monday["closes2"]) == ("16:00", "21:00")


def test_the_second_range_starts_after_the_first(api, merchant, shop) -> None:
    reply = api(merchant).put(HOURS, split_week(opens2="09:00"), format="json")
    assert reply.status_code == 400
    reply = api(merchant).put(HOURS, split_week(closes2=None), format="json")
    assert reply.status_code == 400


def test_open_in_either_range_only(api, merchant, shop) -> None:
    from catalog.hours import is_open
    from catalog.models import Shop

    api(merchant).put(HOURS, split_week(), format="json")
    fresh = Shop.objects.prefetch_related("hours").get(pk=shop.pk)

    assert is_open(fresh, manila(7))
    assert not is_open(fresh, manila(12))
    assert is_open(fresh, manila(17))
    assert not is_open(fresh, manila(22))


def test_second_range_may_run_past_midnight(api, merchant, shop) -> None:
    from catalog.hours import is_open
    from catalog.models import Shop

    api(merchant).put(
        HOURS, split_week(opens2="18:00", closes2="02:00"), format="json"
    )
    fresh = Shop.objects.prefetch_related("hours").get(pk=shop.pk)
    assert is_open(fresh, manila(23, 30))


def test_planned_closures(api, merchant, shop) -> None:
    from catalog.hours import is_open
    from catalog.models import Shop

    today = timezone.localdate()
    dates = [str(today + timedelta(days=10)), str(today + timedelta(days=11))]
    reply = api(merchant).post(
        CLOSURES,
        {"dates": dates, "reason": "holiday", "message": "Merry Christmas!"},
        format="json",
    )
    assert reply.status_code == 201, reply.content
    assert [row["date"] for row in api(merchant).get(CLOSURES).json()] == dates

    noon = datetime.combine(today + timedelta(days=10), time(12), tzinfo=MANILA)
    fresh = Shop.objects.prefetch_related("hours").get(pk=shop.pk)
    assert not is_open(fresh, noon)

    assert api(merchant).delete(f"{CLOSURES}/{dates[0]}").status_code == 204
    assert [row["date"] for row in api(merchant).get(CLOSURES).json()] == dates[1:]


def test_closures_are_future_dates_only(api, merchant, shop) -> None:
    today = timezone.localdate()
    reply = api(merchant).post(
        CLOSURES, {"dates": [str(today)], "reason": "holiday"}, format="json"
    )
    assert reply.status_code == 400


def test_customers_see_the_week_and_closures(api, merchant, shop) -> None:
    api(merchant).put(HOURS, split_week(), format="json")
    soon = timezone.localdate() + timedelta(days=3)
    api(merchant).post(
        CLOSURES, {"dates": [str(soon)], "reason": "holiday"}, format="json"
    )

    body = api().get(f"/api/shops/{shop.pk}").json()
    assert len(body["week"]) == 7
    assert body["week"][0]["opens2"] == "16:00"
    assert body["closures"] == [str(soon)]
