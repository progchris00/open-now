"""UI36-2: admin sessions end after admin_idle_minutes (default 30) without
activity, and 12 hours after signing in at most. Requests marked
X-Background: 1 (polling while nobody touches the page) don't count as
activity. Customer, shop and rider sessions are untouched."""

from __future__ import annotations

import time

from django.test import override_settings

from .test_admin_step_up_ui36 import admin, signed_in  # noqa: F401 - fixtures

PAGE = "/api/admin/settings"


def _age(browser, key: str, seconds: float) -> None:
    session = browser.session
    session[key] = time.time() - seconds
    session.save()


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_active_session_keeps_working(signed_in) -> None:  # noqa: F811
    browser, _ = signed_in
    assert browser.get(PAGE).status_code == 200
    _age(browser, "admin_last_active", 29 * 60)
    assert browser.get(PAGE).status_code == 200
    # That request was activity: the clock starts again.
    assert time.time() - browser.session["admin_last_active"] < 5


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_idle_session_is_signed_out(signed_in) -> None:  # noqa: F811
    from audit.models import AuditLog

    browser, _ = signed_in
    browser.get(PAGE)
    _age(browser, "admin_last_active", 31 * 60)
    reply = browser.get(PAGE)
    assert reply.status_code == 401
    assert reply.json()["code"] == "idle_signed_out"
    # Really signed out: the next request isn't let back in.
    assert browser.get(PAGE).status_code in (401, 403)
    assert AuditLog.objects.filter(what="admin.idle_signed_out").exists()


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_background_requests_are_not_activity(signed_in) -> None:  # noqa: F811
    browser, _ = signed_in
    browser.get(PAGE)
    _age(browser, "admin_last_active", 20 * 60)
    before = browser.session["admin_last_active"]
    assert browser.get(PAGE, HTTP_X_BACKGROUND="1").status_code == 200
    assert browser.session["admin_last_active"] == before


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_twelve_hours_at_most(signed_in) -> None:  # noqa: F811
    browser, _ = signed_in
    browser.get(PAGE)
    _age(browser, "admin_signed_in_at", 12 * 3600 + 60)
    reply = browser.get(PAGE)
    assert reply.status_code == 401
    assert reply.json()["code"] == "idle_signed_out"


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_idle_minutes_follow_the_setting(signed_in, set_settings) -> None:  # noqa: F811
    browser, _ = signed_in
    set_settings(admin_idle_minutes=60)
    browser.get(PAGE)
    _age(browser, "admin_last_active", 45 * 60)
    assert browser.get(PAGE).status_code == 200


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_me_says_how_long(signed_in) -> None:  # noqa: F811
    browser, _ = signed_in
    assert browser.get("/api/auth/me").json()["admin_idle_minutes"] == 30


def test_setting_is_bounded() -> None:
    from settings_store.registry import SETTINGS

    spec = SETTINGS["admin_idle_minutes"]
    assert (spec.min, spec.max) == (15, 120)


def test_customer_sessions_are_untouched() -> None:
    from rest_framework.test import APIClient

    from .conftest import make_user

    api_client = APIClient()
    user = make_user("customer")
    api_client.force_login(user)
    session = api_client.session
    session["admin_last_active"] = time.time() - 10 * 3600
    session.save()
    assert api_client.get("/api/auth/me").status_code == 200
