"""UI35: a new admin sets up in one sitting from the texted link: the
authenticator app first, then a password; then they're signed in (two-step
done) with recovery codes shown once."""

from __future__ import annotations

import pytest

from ops.tests.test_admin_invite_ui34 import invite, token_of
from ops.tests.test_admin_roles_ui31 import admin

PASSWORD = "a long new admin passphrase"


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    monkeypatch.setattr(
        "accounts.admin_alerts._text", lambda **kwargs: sent.append(kwargs)
    )
    return sent


@pytest.fixture(autouse=True)
def clear_limits():
    from django.core.cache import cache

    cache.clear()


def code_for(secret: str) -> str:
    from accounts.totp import current_step, totp

    return totp(secret, current_step())


def test_start_shows_the_authenticator_step(api, set_settings, texts) -> None:
    invite(api, admin())
    reply = api().post(
        "/api/admin/setup/start", {"token": token_of(texts)}, format="json"
    )
    assert reply.status_code == 200, reply.data
    assert reply.data["step"] == "authenticator"
    assert reply.data["name"] == "Bea Santos"
    assert reply.data["role"] == "finance" and reply.data["role_label"] == "Finance"
    assert reply.data["secret"] and reply.data["otpauth_url"].startswith("otpauth://")
    # The same secret again on a reload, not a new one.
    again = api().post(
        "/api/admin/setup/start", {"token": token_of(texts)}, format="json"
    )
    assert again.data["secret"] == reply.data["secret"]


def test_wrong_code_is_refused(api, set_settings, texts) -> None:
    invite(api, admin())
    token = token_of(texts)
    api().post("/api/admin/setup/start", {"token": token}, format="json")
    reply = api().post(
        "/api/admin/setup/authenticator",
        {"token": token, "code": "000000"},
        format="json",
    )
    assert reply.status_code == 400 and reply.data["code"] == "bad_code"


def test_password_needs_the_authenticator_first(api, set_settings, texts) -> None:
    invite(api, admin())
    reply = api().post(
        "/api/admin/setup",
        {"token": token_of(texts), "password": PASSWORD},
        format="json",
    )
    assert reply.status_code == 400 and reply.data["code"] == "authenticator_first"


def test_after_the_app_step_it_resumes_at_password(api, set_settings, texts) -> None:
    invite(api, admin())
    token = token_of(texts)
    start = api().post("/api/admin/setup/start", {"token": token}, format="json")
    api().post(
        "/api/admin/setup/authenticator",
        {"token": token, "code": code_for(start.data["secret"])},
        format="json",
    )
    again = api().post("/api/admin/setup/start", {"token": token}, format="json")
    assert again.data["step"] == "password"
    assert not again.data.get("secret")


def test_full_run_signs_them_in_with_their_role(api, set_settings, texts) -> None:
    from rest_framework.test import APIClient

    from accounts.models import Account, AdminAuthenticator
    from audit.models import AuditLog

    invite(api, admin())
    token = token_of(texts)
    browser = APIClient()  # one browser, keeps its session cookie
    start = browser.post("/api/admin/setup/start", {"token": token}, format="json")
    browser.post(
        "/api/admin/setup/authenticator",
        {"token": token, "code": code_for(start.data["secret"])},
        format="json",
    )
    done = browser.post(
        "/api/admin/setup", {"token": token, "password": PASSWORD}, format="json"
    )
    assert done.status_code == 200, done.data
    assert len(done.data["recovery_codes"]) == 10
    me = browser.get("/api/auth/me").json()
    assert me["role"] == "admin" and me["admin_access"] == "finance"
    assert me["mfa_verified"] is True
    # An admin-only page works: signed in with two-step done.
    assert browser.get("/api/admin/audit").status_code == 200
    account = Account.objects.get(mobile="+639175550001")
    assert AdminAuthenticator.objects.get(user=account.user).confirmed_at
    assert AuditLog.objects.filter(what="admin.mfa_enrolled", who=account.user).exists()
    assert AuditLog.objects.filter(what="admin.signed_in", who=account.user).exists()
    # The link is used up at every step.
    for path in ("/api/admin/setup/start", "/api/admin/setup/authenticator"):
        reply = api().post(path, {"token": token, "code": "123456"}, format="json")
        assert reply.status_code == 400 and reply.data["code"] == "link_expired"


def test_unknown_link_is_refused_at_start(api, set_settings) -> None:
    reply = api().post("/api/admin/setup/start", {"token": "nope"}, format="json")
    assert reply.status_code == 400 and reply.data["code"] == "link_expired"


def test_switched_off_admin_cannot_use_their_link(api, set_settings, texts) -> None:
    from accounts.models import Account

    invite(api, admin())
    Account.objects.filter(mobile="+639175550001").update(
        status=Account.Status.DISABLED
    )
    reply = api().post(
        "/api/admin/setup/start", {"token": token_of(texts)}, format="json"
    )
    assert reply.status_code == 400 and reply.data["code"] == "link_expired"


def test_setup_steps_share_the_limit(api, set_settings) -> None:
    for _ in range(10):
        api().post("/api/admin/setup/start", {"token": "nope"}, format="json")
    reply = api().post(
        "/api/admin/setup/authenticator",
        {"token": "nope", "code": "123456"},
        format="json",
    )
    assert reply.status_code == 429
