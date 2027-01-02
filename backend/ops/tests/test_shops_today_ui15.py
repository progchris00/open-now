"""UI15-4: Today's shops: hours today, check-in time, place, last 7 days,
filters by place, and each admin's cards, columns and filters."""

from __future__ import annotations

from datetime import time, timedelta

import pytest

from .conftest import make_shop, make_user

URL = "/api/admin/shops-today"
PREF = "/api/admin/preferences/shops-today"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def andagaw():
    from places.models import Barangay

    return Barangay.objects.get(name="Andagaw", city__name="Kalibo")


def test_rows_carry_hours_checkin_time_place_and_week(api, admin, area, food) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn, Shop

    shop = make_shop(area, food, name="Kape")
    Shop.objects.filter(pk=shop.pk).update(place=andagaw())
    today = local_now().date()
    DailyCheckIn.objects.create(
        shop=shop, date=today, answer="different", opens=time(9), closes=time(17)
    )
    DailyCheckIn.objects.create(
        shop=shop,
        date=today - timedelta(days=1),
        answer="closed",
        private_reason="sick",
    )
    row = next(
        r for r in api(admin).get(URL, {"area": area.pk}).json() if r["id"] == shop.pk
    )
    assert row["hours_today"] == "9:00 AM – 5:00 PM"
    assert row["checked_in_at"] is not None
    assert (
        row["barangay"] == "Andagaw"
        and row["city"] == "Kalibo"
        and row["province"] == "Aklan"
    )
    assert row["area_name"] == area.name
    week = {d["date"]: d["answer"] for d in row["last_7"]}
    assert len(row["last_7"]) == 7
    assert week[today.isoformat()] == "different"
    assert week[(today - timedelta(days=1)).isoformat()] == "closed"
    assert week[(today - timedelta(days=2)).isoformat()] is None


def test_closed_and_no_hours_read_in_words(api, admin, area, food) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn

    closed = make_shop(area, food)
    DailyCheckIn.objects.create(
        shop=closed, date=local_now().date(), answer="closed", private_reason="sick"
    )
    never = make_shop(area, food, hours=None)
    rows = {r["id"]: r for r in api(admin).get(URL, {"area": area.pk}).json()}
    assert rows[closed.pk]["hours_today"] == "Closed today"
    assert rows[closed.pk]["checked_in_at"] is not None
    assert rows[never.pk]["hours_today"] == "Closed today"
    assert rows[never.pk]["checked_in_at"] is None


def test_filter_by_place(api, admin, area, food) -> None:
    from catalog.models import Shop

    here = make_shop(area, food)
    elsewhere = make_shop(area, food)
    place = andagaw()
    Shop.objects.filter(pk=here.pk).update(place=place)
    client = api(admin)
    for params in (
        {"barangay": place.pk},
        {"city": place.city_id},
        {"province": place.city.province_id},
    ):
        ids = {r["id"] for r in client.get(URL, params).json()}
        assert here.pk in ids and elsewhere.pk not in ids, params
    assert client.get(URL, {"city": "nope"}).status_code == 400


def test_preference_defaults_save_and_validation(api, admin) -> None:
    client = api(admin)
    default = client.get(PREF).json()
    assert default["cards"] == [
        "open_today",
        "open_now",
        "closed_today",
        "no_answer",
        "all",
    ]
    assert [c["key"] for c in default["columns"]][0] == "shop"
    assert default["filters"] == ["location", "search"]
    body = {
        "cards": ["no_answer", "all"],
        "columns": [
            {"key": "shop"},
            {"key": "hours", "label": "Open"},
            {"key": "reach"},
        ],
        "filters": ["location"],
    }
    assert client.put(PREF, body, format="json").status_code == 200
    assert client.get(PREF).json() == body
    bad = [
        {**body, "cards": []},
        {**body, "cards": ["nope"]},
        {**body, "columns": [{"key": "hours"}, {"key": "shop"}]},  # Shop stays first
        {**body, "filters": ["location", "location"]},
    ]
    for b in bad:
        assert client.put(PREF, b, format="json").status_code == 400, b


def test_ui48_last_28_days_oldest_first_and_join_date(api, admin, area, food) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn

    shop = make_shop(area, food, name="Calendar")
    today = local_now().date()
    DailyCheckIn.objects.create(
        shop=shop,
        date=today - timedelta(days=20),
        answer="closed",
        private_reason="holiday",
    )
    row = next(
        r for r in api(admin).get(URL, {"area": area.pk}).json() if r["id"] == shop.pk
    )
    days = row["last_28"]
    assert len(days) == 28
    assert days[0]["date"] == (today - timedelta(days=27)).isoformat()
    assert days[-1]["date"] == today.isoformat()
    assert {d["date"]: d["answer"] for d in days}[
        (today - timedelta(days=20)).isoformat()
    ] == "closed"
    assert row["joined_on"] == today.isoformat()
    assert len(row["last_7"]) == 7
