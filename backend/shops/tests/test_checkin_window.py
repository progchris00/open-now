"""The daily check-in comes first, from one hour before opening (M1).

Today's check-in says when its window opens (opening time minus
checkin_lead_minutes, default 60) and whether the merchant must answer now:
not answered yet, a normal open day, and the window is open. A day the shop
is usually closed has no window.
"""

from __future__ import annotations

from datetime import datetime, time
from zoneinfo import ZoneInfo

import pytest

from .conftest import make_shop, make_user

MANILA = ZoneInfo("Asia/Manila")
MONDAY = datetime(2026, 11, 30, tzinfo=MANILA)


def at(hour: int, minute: int = 0) -> datetime:
    return MONDAY.replace(hour=hour, minute=minute)


@pytest.fixture
def shop(area, food, set_settings):
    set_settings(checkin_lead_minutes=60)
    return make_shop(
        area, food, owner=make_user("merchant"), hours=(time(8, 0), time(17, 0))
    )


def body(shop, now):
    from shops.hours_views import checkin_body

    return checkin_body(shop, now=now)


def test_the_window_opens_one_hour_before_opening(shop) -> None:
    before = body(shop, at(6, 30))
    assert before["window_opens_at"] == at(7, 0)
    assert before["must_answer"] is False

    assert body(shop, at(7, 0))["must_answer"] is True
    assert body(shop, at(9, 0))["must_answer"] is True


def test_answered_today_means_no_question(shop) -> None:
    from shops.services import CheckInAnswer, check_in

    check_in(shop, CheckInAnswer(answer="usual"), by=shop.owner, now=at(7, 5))

    assert body(shop, at(7, 10))["must_answer"] is False


def test_a_usually_closed_day_has_no_window(area, food, set_settings) -> None:
    closed = make_shop(area, food, owner=make_user("merchant"), hours=None)

    today = body(closed, at(9, 0))
    assert today["window_opens_at"] is None
    assert today["must_answer"] is False


def test_the_lead_time_is_a_setting(shop, set_settings) -> None:
    set_settings(checkin_lead_minutes=30)

    assert body(shop, at(7, 0))["window_opens_at"] == at(7, 30)
    assert body(shop, at(7, 15))["must_answer"] is False


def test_the_api_returns_the_window(api, shop) -> None:
    reply = api(shop.owner).get("/api/merchant/checkin").json()

    assert "window_opens_at" in reply and "must_answer" in reply


def test_the_setting_is_described_as_used() -> None:
    from settings_store.descriptions import DESCRIPTIONS

    assert not DESCRIPTIONS["checkin_lead_minutes"].startswith("Not used")
