"""Store hours, own rider (S2-05.1) and the daily check-in (S2-06.1).

Rules:
- GET/PUT /api/merchant/hours: the usual hours for each weekday and whether
  the shop uses its own rider. PUT replaces all seven days; a closed day
  needs no times; an open day needs both.
- GET /api/merchant/checkin: today's answer (or none yet) with today's
  usual hours. POST answers it:
    usual      open on the usual hours
    different  open today on other hours (half day or custom)
    closed     closed today (and for `days` days), with a private reason
               and an optional message customers see
- Switching to closed turns ordering off at once; the reason never reaches
  customers. A shop that does not answer opens on its usual hours.
"""

from __future__ import annotations

from datetime import time, timedelta

import pytest

from .conftest import make_shop, make_user

HOURS_URL = "/api/merchant/hours"
CHECKIN_URL = "/api/merchant/checkin"


@pytest.fixture
def merchant(set_settings):
    return make_user("merchant")


@pytest.fixture
def shop(merchant, area, food):
    return make_shop(area, food, owner=merchant)


def week(opens="08:00", closes="17:00", closed_days=()):
    return [
        {"day": day, "opens": None, "closes": None, "closed": True}
        if day in closed_days
        else {"day": day, "opens": opens, "closes": closes, "closed": False}
        for day in range(7)
    ]


# --- Hours --------------------------------------------------------------------------


def test_read_hours(api, merchant, shop) -> None:
    body = api(merchant).get(HOURS_URL).json()

    assert len(body["days"]) == 7
    assert body["uses_own_rider"] is False


def test_replace_hours_and_own_rider(api, merchant, shop) -> None:
    from catalog.models import StoreHours

    response = api(merchant).put(
        HOURS_URL,
        {"days": week(closed_days=(6,)), "uses_own_rider": True},
        format="json",
    )

    assert response.status_code == 200, response.content
    sunday = StoreHours.objects.get(shop=shop, day=6)
    monday = StoreHours.objects.get(shop=shop, day=0)
    assert sunday.closed is True
    assert monday.opens == time(8, 0) and monday.closes == time(17, 0)
    shop.refresh_from_db()
    assert shop.uses_own_rider is True


def test_open_day_needs_both_times(api, merchant, shop) -> None:
    days = week()
    days[2] = {"day": 2, "opens": "08:00", "closes": None, "closed": False}

    response = api(merchant).put(
        HOURS_URL, {"days": days, "uses_own_rider": False}, format="json"
    )
    assert response.status_code == 400


def test_all_seven_days_required(api, merchant, shop) -> None:
    response = api(merchant).put(
        HOURS_URL, {"days": week()[:6], "uses_own_rider": False}, format="json"
    )
    assert response.status_code == 400


def test_hours_change_is_audited(api, merchant, shop) -> None:
    from audit.models import AuditLog

    api(merchant).put(
        HOURS_URL, {"days": week(), "uses_own_rider": False}, format="json"
    )

    assert AuditLog.objects.filter(
        what="shop.hours_changed", target_id=str(shop.pk)
    ).exists()


@pytest.mark.parametrize("role", ["customer", "rider"])
def test_only_merchants_edit_hours(api, set_settings, role) -> None:
    assert api(make_user(role)).get(HOURS_URL).status_code == 403


# --- Check-in -----------------------------------------------------------------------


def test_no_answer_yet(api, merchant, shop) -> None:
    body = api(merchant).get(CHECKIN_URL).json()

    assert body["answer"] is None
    assert body["usual_opens"] == "00:00"


def test_answer_usual_hours(api, merchant, shop) -> None:
    from catalog.models import DailyCheckIn

    response = api(merchant).post(CHECKIN_URL, {"answer": "usual"}, format="json")

    assert response.status_code == 200, response.content
    assert response.json()["answer"] == "usual"
    assert DailyCheckIn.objects.filter(shop=shop).count() == 1


def test_closed_turns_ordering_off_and_keeps_the_reason_private(
    api, merchant, shop
) -> None:
    response = api(merchant).post(
        CHECKIN_URL,
        {"answer": "closed", "reason": "sick", "message": "Back tomorrow!"},
        format="json",
    )

    assert response.status_code == 200, response.content
    listed = api().get(f"/api/shops?area={shop.area_id}").json()["shops"][0]
    assert listed["is_open"] is False and listed["can_order"] is False
    assert listed["notice"] == "Back tomorrow!"
    assert "sick" not in api().get(f"/api/shops/{shop.pk}").content.decode()


def test_closed_for_several_days(api, merchant, shop) -> None:
    from catalog.hours import is_open, local_now

    api(merchant).post(
        CHECKIN_URL, {"answer": "closed", "reason": "holiday", "days": 3}, format="json"
    )

    today = local_now()
    noon = today.replace(hour=12, minute=0)
    assert not is_open(shop, noon)
    assert not is_open(shop, noon + timedelta(days=2))
    assert is_open(shop, noon + timedelta(days=3))


def test_closed_needs_a_reason(api, merchant, shop) -> None:
    response = api(merchant).post(CHECKIN_URL, {"answer": "closed"}, format="json")

    assert response.status_code == 400


def test_different_hours_today(api, merchant, shop) -> None:
    from catalog.hours import is_open, local_now

    response = api(merchant).post(
        CHECKIN_URL,
        {"answer": "different", "opens": "08:00", "closes": "12:00"},
        format="json",
    )

    assert response.status_code == 200, response.content
    today = local_now()
    assert is_open(shop, today.replace(hour=9, minute=0))
    assert not is_open(shop, today.replace(hour=13, minute=0))


def test_answering_again_replaces_todays_answer(
    api, merchant, shop, set_settings
) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn

    set_settings(checkin_change_until=24)  # M2: never locked, any hour

    api(merchant).post(
        CHECKIN_URL, {"answer": "closed", "reason": "repairs"}, format="json"
    )
    api(merchant).post(
        CHECKIN_URL,
        {"answer": "usual", "change_reason": "Tapped by mistake"},  # M9
        format="json",
    )

    today = DailyCheckIn.objects.get(shop=shop, date=local_now().date())
    assert today.answer == "usual"


def test_checkin_is_audited(api, merchant, shop) -> None:
    from audit.models import AuditLog

    api(merchant).post(CHECKIN_URL, {"answer": "usual"}, format="json")

    assert AuditLog.objects.filter(
        what="shop.checked_in", target_id=str(shop.pk)
    ).exists()


def test_check_in_wins_over_usual_hours_for_that_day_only() -> None:
    """Pure rule: the day's answer decides; other days use store hours."""
    from catalog.hours import hours_for_day

    usual = (time(8, 0), time(17, 0), False)
    assert hours_for_day(usual, None) == (time(8, 0), time(17, 0), False)
    assert hours_for_day(usual, ("closed", None, None)) == (None, None, True)
    assert hours_for_day(usual, ("different", time(13, 0), time(20, 0))) == (
        time(13, 0),
        time(20, 0),
        False,
    )
    assert hours_for_day(usual, ("usual", None, None)) == usual


def test_hours_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema[HOURS_URL]["PUT"] is not None
    assert schema[CHECKIN_URL]["POST"] is not None
