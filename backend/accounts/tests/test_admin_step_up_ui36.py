"""UI36-1: risky admin actions need the authenticator code again within the
last 10 minutes (step-up). Without it: 403 step_up_required. POST
/api/admin/step-up {code} (an authenticator or a recovery code) opens the
window. Follows ADMIN_MFA_REQUIRED, like two-step sign-in itself."""

from __future__ import annotations

import time
from datetime import timedelta

import pytest
from django.test import override_settings
from django.utils import timezone

from .test_admin_mfa import PASSWORD, code_for, login

RISKY = "/api/admin/settings/delivery_fee"


@pytest.fixture
def admin(set_settings):
    from .conftest import make_user

    set_settings(otp_max_attempts=5, otp_block_minutes=15)
    user = make_user("admin")
    user.set_password(PASSWORD)
    user.save(update_fields=["password"])
    return user


@pytest.fixture
def signed_in(admin):
    """A real browser session: password, then the authenticator code."""
    from rest_framework.test import APIClient

    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    secret = new_secret()
    AdminAuthenticator.objects.create(
        user=admin, secret=secret, confirmed_at=timezone.now()
    )
    browser = APIClient()
    assert login(browser, admin).status_code == 200
    # The previous step's code is accepted (one step of drift), but only if no
    # 30 s boundary passes before it is checked: start clear of the boundary.
    left = 30 - time.time() % 30
    if left < 3:
        time.sleep(left + 0.1)
    verified = browser.post(
        "/api/admin/mfa/verify", {"code": code_for(secret, -1)}, format="json"
    )
    assert verified.status_code == 200, verified.content
    return browser, secret


def test_every_step_up_view_is_an_admin_write() -> None:
    from accounts.roles import STEP_UP_VIEWS, VIEW_CAP

    assert STEP_UP_VIEWS <= set(VIEW_CAP)
    for name in (
        "accounts.views.AdminAccessView",
        "accounts.views.AdminTeamView",
        "accounts.views.AdminResendInviteView",
        "accounts.views.AdminStatusView",
        "accounts.views.AdminOwnerResetView",
        "settings_store.views.admin_setting",
        "billing.views.AdminBillPaymentView",
        "cash.views.CashCorrectionView",
        "ops.views.CashCaseDecisionView",
    ):
        assert name in STEP_UP_VIEWS, name


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_risky_write_needs_a_fresh_code(signed_in) -> None:
    browser, secret = signed_in
    # Signing in just now doesn't count: the step-up is its own moment.
    refused = browser.patch(RISKY, {"value": 50}, format="json")
    assert refused.status_code == 403
    assert refused.json()["code"] == "step_up_required"
    ok = browser.post("/api/admin/step-up", {"code": code_for(secret)}, format="json")
    assert ok.status_code == 200, ok.content
    again = browser.patch(RISKY, {"value": 50}, format="json")
    assert again.status_code != 403, again.content


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_reads_and_ordinary_writes_need_no_step_up(signed_in) -> None:
    browser, _ = signed_in
    assert browser.get("/api/admin/settings").status_code == 200
    reply = browser.put("/api/admin/preferences/tables", {"tables": {}}, format="json")
    assert not (
        reply.status_code == 403 and reply.json().get("code") == "step_up_required"
    )


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_the_window_lasts_ten_minutes(signed_in) -> None:
    browser, secret = signed_in
    browser.post("/api/admin/step-up", {"code": code_for(secret)}, format="json")
    session = browser.session
    session["admin_step_up_at"] = (timezone.now() - timedelta(minutes=11)).timestamp()
    session.save()
    refused = browser.patch(RISKY, {"value": 50}, format="json")
    assert refused.json()["code"] == "step_up_required"


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_wrong_code_and_no_reuse(signed_in) -> None:
    browser, secret = signed_in
    bad = browser.post("/api/admin/step-up", {"code": "000000"}, format="json")
    assert bad.status_code == 400 and bad.json()["code"] == "bad_code"
    # The code used to sign in can't be used again.
    reused = browser.post(
        "/api/admin/step-up", {"code": code_for(secret, -1)}, format="json"
    )
    assert reused.status_code == 400


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_a_recovery_code_works_once(signed_in, admin) -> None:
    from accounts.admin_recovery import new_codes

    browser, _ = signed_in
    codes = new_codes(admin)
    ok = browser.post("/api/admin/step-up", {"code": codes[0]}, format="json")
    assert ok.status_code == 200, ok.content
    again = browser.post("/api/admin/step-up", {"code": codes[0]}, format="json")
    assert again.status_code == 400


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_step_up_is_audited(signed_in) -> None:
    from audit.models import AuditLog

    browser, secret = signed_in
    browser.post("/api/admin/step-up", {"code": code_for(secret)}, format="json")
    assert AuditLog.objects.filter(what="admin.step_up").exists()


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_too_many_wrong_codes_block(signed_in) -> None:
    browser, secret = signed_in
    for _ in range(5):
        browser.post("/api/admin/step-up", {"code": "000000"}, format="json")
    blocked = browser.post(
        "/api/admin/step-up", {"code": code_for(secret)}, format="json"
    )
    assert blocked.status_code in (400, 429)
    assert blocked.json()["code"] == "blocked"


def test_off_when_two_step_is_off(admin) -> None:
    """Test settings switch two-step off; step-up follows it."""
    from rest_framework.test import APIClient

    client = APIClient()
    client.force_authenticate(user=admin)
    reply = client.patch(RISKY, {"value": 50}, format="json")
    assert not (
        reply.status_code == 403 and reply.data.get("code") == "step_up_required"
    )
