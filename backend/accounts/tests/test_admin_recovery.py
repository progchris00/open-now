"""Admin recovery codes and authenticator security (A2).

- The first authenticator code (enrolment) returns 10 one-time recovery
  codes, shown once and stored only as hashes.
- POST /api/admin/mfa/recovery {code}: after the password step, an unused
  recovery code signs the admin in instead of the authenticator code. Each
  code works once; audited; the answer says how many are left.
- /api/admin/security (verified admin): codes left, recent sign-ins from the
  audit log; regenerate codes (the current authenticator code required,
  old codes stop working); set up a new authenticator (current code, then
  a code from the new app).
"""

from __future__ import annotations

import pytest
from django.test import override_settings

from .test_admin_mfa import APIClient, admin, browser, code_for, login  # noqa: F401


def enrol(browser, admin):  # noqa: F811
    secret = login(browser, admin).json()["secret"]
    reply = browser.post(
        "/api/admin/mfa/verify", {"code": code_for(secret)}, format="json"
    )
    assert reply.status_code == 200, reply.content
    return secret, reply.json()


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_enrolment_gives_ten_hashed_codes(browser, admin) -> None:  # noqa: F811
    from accounts.models import AdminRecoveryCode

    _, body = enrol(browser, admin)

    codes = body["recovery_codes"]
    assert len(codes) == 10 and len(set(codes)) == 10
    stored = list(AdminRecoveryCode.objects.filter(user=admin))
    assert len(stored) == 10
    assert all(code not in row.code_hash for code in codes for row in stored)


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_a_recovery_code_signs_in_once(browser, admin) -> None:  # noqa: F811
    from audit.models import AuditLog

    _, body = enrol(browser, admin)
    code = body["recovery_codes"][0]

    other = APIClient()
    login(other, admin)
    used = other.post("/api/admin/mfa/recovery", {"code": code}, format="json")
    assert used.status_code == 200, used.content
    assert used.json()["recovery_codes_left"] == 9
    assert other.get("/api/admin/dashboard").status_code == 200
    assert AuditLog.objects.filter(what="admin.recovery_code_used").exists()

    again = APIClient()
    login(again, admin)
    assert (
        again.post("/api/admin/mfa/recovery", {"code": code}, format="json").status_code
        == 400
    )


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_recovery_needs_the_password_step(admin) -> None:  # noqa: F811
    stranger = APIClient()
    reply = stranger.post(
        "/api/admin/mfa/recovery", {"code": "abcd-efgh"}, format="json"
    )

    assert reply.status_code == 400


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_regenerating_invalidates_the_old_codes(browser, admin) -> None:  # noqa: F811
    secret, body = enrol(browser, admin)
    old = body["recovery_codes"][0]

    wrong = browser.post(
        "/api/admin/security/recovery-codes", {"code": "000000"}, format="json"
    )
    assert wrong.status_code == 400
    fresh = browser.post(
        "/api/admin/security/recovery-codes",
        {"code": code_for(secret, offset_steps=1)},
        format="json",
    )
    assert fresh.status_code == 200, fresh.content
    assert len(fresh.json()["recovery_codes"]) == 10

    other = APIClient()
    login(other, admin)
    assert (
        other.post("/api/admin/mfa/recovery", {"code": old}, format="json").status_code
        == 400
    )


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_the_security_page(browser, admin) -> None:  # noqa: F811
    enrol(browser, admin)

    page = browser.get("/api/admin/security").json()

    assert page["recovery_codes_left"] == 10
    assert page["authenticator_since"] is not None
    assert page["recent_sign_ins"][0]["how"] == "authenticator"


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_set_up_a_new_authenticator(browser, admin) -> None:  # noqa: F811
    from accounts.models import AdminAuthenticator
    from audit.models import AuditLog

    secret, _ = enrol(browser, admin)

    refused = browser.post(
        "/api/admin/security/authenticator", {"code": "000000"}, format="json"
    )
    assert refused.status_code == 400
    started = browser.post(
        "/api/admin/security/authenticator",
        {"code": code_for(secret, offset_steps=1)},
        format="json",
    )
    assert started.status_code == 200, started.content
    new_secret = started.json()["secret"]
    assert started.json()["otpauth_url"].startswith("otpauth://totp/")
    assert new_secret != secret

    confirmed = browser.post(
        "/api/admin/security/authenticator/confirm",
        {"code": code_for(new_secret)},
        format="json",
    )
    assert confirmed.status_code == 200, confirmed.content
    assert AdminAuthenticator.objects.get(user=admin).secret == new_secret
    assert AuditLog.objects.filter(what="admin.mfa_replaced").exists()


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_security_needs_a_verified_admin(admin) -> None:  # noqa: F811
    client = APIClient()
    client.force_login(admin)  # a phone-code session, not verified

    assert client.get("/api/admin/security").status_code == 403


@pytest.mark.parametrize("unused", [None])
def test_reset_admin_mfa_still_exists(unused) -> None:
    import importlib

    assert importlib.import_module("accounts.management.commands.reset_admin_mfa")
