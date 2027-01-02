"""UI8-8: security texts for admins, their switches, and the admin team list."""

from __future__ import annotations

import time

import pytest
from django.utils import timezone

from .conftest import make_user

PASSWORD = "correct horse battery staple"
LAPTOP = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"
PHONE = (
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 "
    "Chrome/131.0 Mobile Safari/537.36"
)


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    from accounts import admin_alerts

    monkeypatch.setattr(admin_alerts, "_text", lambda **kw: sent.append(kw))
    return sent


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache

    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    cache.clear()
    set_settings(otp_max_attempts=20, otp_block_minutes=15)
    user = make_user("admin")
    user.set_password(PASSWORD)
    user.save(update_fields=["password"])
    AdminAuthenticator.objects.create(
        user=user, secret=new_secret(), confirmed_at=timezone.now()
    )
    return user


def browser(ua: str):
    from rest_framework.test import APIClient

    return APIClient(HTTP_USER_AGENT=ua, REMOTE_ADDR="203.0.113.9")


def sign_in(client, user, offset: int) -> None:
    from accounts.totp import totp

    client.post(
        "/api/admin/login",
        {"mobile": user.account.mobile, "password": PASSWORD},
        format="json",
    )
    user.admin_authenticator.refresh_from_db()
    code = totp(user.admin_authenticator.secret, int(time.time()) // 30 + offset)
    assert (
        client.post("/api/admin/mfa/verify", {"code": code}, format="json").status_code
        == 200
    )


def test_text_on_a_new_device_only(admin, texts) -> None:
    sign_in(browser(LAPTOP), admin, -1)
    sign_in(browser(LAPTOP), admin, 0)
    sign_in(browser(PHONE), admin, 1)
    devices = [t["message"] for t in texts if "new sign-in" in t["message"]]
    # The first device ever is not "new"; the same device again is not either.
    assert len(devices) == 1 and "Chrome on Android" in devices[0]
    assert texts[0]["to"] == admin.account.mobile


def test_text_after_five_failed_tries_once(admin, texts) -> None:
    client = browser(LAPTOP)
    for _ in range(7):
        client.post(
            "/api/admin/login",
            {"mobile": admin.account.mobile, "password": "nope"},
            format="json",
        )
    failed = [t for t in texts if "failed" in t["message"]]
    assert len(failed) == 1


def test_switches_turn_texts_off(admin, texts) -> None:
    client = browser(LAPTOP)
    sign_in(client, admin, -1)
    url = "/api/admin/security/alerts"
    # UI36-8: plus the weekly summary, off for admins who are not owners.
    assert client.get(url).json() == {
        "new_device": True,
        "failed_tries": True,
        "weekly_summary": False,
    }
    assert (
        client.put(
            url, {"new_device": False, "failed_tries": True}, format="json"
        ).status_code
        == 200
    )
    sign_in(browser(PHONE), admin, 0)
    assert not [t for t in texts if "new sign-in" in t["message"]]


def test_old_number_is_told_when_it_changes(admin, texts, sent_sms, mobile) -> None:
    from rest_framework.test import APIClient

    from accounts.totp import totp

    old = admin.account.mobile
    client = APIClient()
    client.force_authenticate(admin)
    code = totp(admin.admin_authenticator.secret, int(time.time()) // 30)
    client.post(
        "/api/me/mobile/code",
        {"mobile": mobile, "authenticator_code": code},
        format="json",
    )
    client.post(
        "/api/me/mobile",
        {"mobile": mobile, "code": sent_sms[-1]["code"]},
        format="json",
    )
    told = [t for t in texts if t["to"] == old]
    assert told and "changed" in told[0]["message"]


def test_team_lists_admins(admin, texts) -> None:
    other = make_user("admin")
    client = browser(LAPTOP)
    sign_in(client, admin, -1)
    team = client.get("/api/admin/team").json()
    rows = {r["mobile"]: r for r in team}
    assert rows[admin.account.mobile]["authenticator_on"] is True
    assert rows[admin.account.mobile]["last_sign_in"] is not None
    assert rows[admin.account.mobile]["you"] is True
    assert rows[other.account.mobile]["authenticator_on"] is False
