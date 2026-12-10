"""UI8-7: an admin sees and ends their sessions, sees failed sign-ins, and
changes the password (current password + authenticator code)."""

from __future__ import annotations

import time

import pytest
from django.utils import timezone

from .conftest import make_user

PASSWORD = "correct horse battery staple"
UA_PHONE = (
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 "
    "Chrome/131.0 Mobile Safari/537.36"
)
UA_LAPTOP = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "Chrome/131.0 Safari/537.36"
)


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache

    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    cache.clear()
    set_settings(otp_max_attempts=10, otp_block_minutes=15)
    user = make_user("admin")
    user.set_password(PASSWORD)
    user.save(update_fields=["password"])
    AdminAuthenticator.objects.create(
        user=user, secret=new_secret(), confirmed_at=timezone.now()
    )
    return user


def client(ua: str):
    from rest_framework.test import APIClient

    return APIClient(HTTP_USER_AGENT=ua, REMOTE_ADDR="203.0.113.45")


def code(user, step_offset: int = 0) -> str:
    from accounts.totp import totp

    user.admin_authenticator.refresh_from_db()
    return totp(user.admin_authenticator.secret, int(time.time()) // 30 + step_offset)


def sign_in(browser, user, offset: int = 0) -> None:
    browser.post(
        "/api/admin/login",
        {"mobile": user.account.mobile, "password": PASSWORD},
        format="json",
    )
    reply = browser.post(
        "/api/admin/mfa/verify", {"code": code(user, offset)}, format="json"
    )
    assert reply.status_code == 200, reply.content


def test_sessions_list_and_sign_out(admin) -> None:
    laptop, phone = client(UA_LAPTOP), client(UA_PHONE)
    sign_in(laptop, admin, -1)
    sign_in(phone, admin, 0)

    rows = laptop.get("/api/admin/security/sessions").json()
    assert len(rows) == 2
    mine = next(r for r in rows if r["current"])
    other = next(r for r in rows if not r["current"])
    assert mine["device"] == "Chrome on Windows"
    assert other["device"] == "Chrome on Android"
    assert other["ip"] == "203.0.113.x"

    assert (
        laptop.post(f"/api/admin/security/sessions/{mine['id']}/end").status_code == 400
    )
    assert (
        laptop.post(f"/api/admin/security/sessions/{other['id']}/end").status_code
        == 204
    )
    assert phone.get("/api/admin/dashboard").status_code == 403
    assert laptop.get("/api/admin/dashboard").status_code == 200


def test_sign_out_everywhere_else(admin) -> None:
    laptop, phone = client(UA_LAPTOP), client(UA_PHONE)
    sign_in(laptop, admin, -1)
    sign_in(phone, admin, 0)
    reply = laptop.post("/api/admin/security/sessions/end-others")
    assert reply.status_code == 200 and reply.json() == {"ended": 1}
    assert phone.get("/api/admin/dashboard").status_code == 403
    assert len(laptop.get("/api/admin/security/sessions").json()) == 1


def test_failed_attempts_show_in_history(admin) -> None:
    laptop = client(UA_LAPTOP)
    laptop.post(
        "/api/admin/login",
        {"mobile": admin.account.mobile, "password": "nope"},
        format="json",
    )
    sign_in(laptop, admin)
    rows = laptop.get("/api/admin/security/history").json()
    assert [r["ok"] for r in rows[:2]] == [True, False]
    assert rows[1]["reason"] == "Wrong password"
    assert rows[0]["device"] == "Chrome on Windows"
    failed = laptop.get("/api/admin/security/history", {"failed": "1"}).json()
    assert all(not r["ok"] for r in failed) and failed


def test_change_password(admin) -> None:
    laptop, phone = client(UA_LAPTOP), client(UA_PHONE)
    sign_in(laptop, admin, -1)
    sign_in(phone, admin, 0)
    url = "/api/admin/security/password"
    new = "a much longer new passphrase 2026"
    wrong = laptop.post(
        url, {"current": "nope", "new": new, "code": code(admin, 1)}, format="json"
    )
    assert wrong.status_code == 400 and wrong.json()["code"] == "wrong_password"
    weak = laptop.post(
        url,
        {"current": PASSWORD, "new": "short", "code": code(admin, 1)},
        format="json",
    )
    assert weak.status_code == 400
    ok = laptop.post(
        url, {"current": PASSWORD, "new": new, "code": code(admin, 1)}, format="json"
    )
    assert ok.status_code == 200, ok.content
    admin.refresh_from_db()
    assert admin.check_password(new)
    # This device stays signed in; the others are signed out.
    assert laptop.get("/api/admin/dashboard").status_code == 200
    assert phone.get("/api/admin/dashboard").status_code == 403


def test_endpoints_are_admin_only(set_settings) -> None:
    from rest_framework.test import APIClient

    other = APIClient()
    other.force_authenticate(make_user("customer"))
    assert other.get("/api/admin/security/sessions").status_code == 403


def test_wrong_recovery_code_is_kept_in_the_history(admin) -> None:
    """UI10-2: the failed try survives the rolled-back recovery step."""
    from accounts.models import AdminSignInAttempt

    laptop = client(UA_LAPTOP)
    laptop.post(
        "/api/admin/login",
        {"mobile": admin.account.mobile, "password": PASSWORD},
        format="json",
    )
    reply = laptop.post("/api/admin/mfa/recovery", {"code": "zzzz-0000"}, format="json")
    assert reply.status_code == 400
    row = AdminSignInAttempt.objects.filter(mobile=admin.account.mobile).first()
    assert row is not None and row.ok is False and row.reason == "Wrong recovery code"
