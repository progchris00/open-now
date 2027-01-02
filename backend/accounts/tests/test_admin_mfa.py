"""Admins sign in with a password and an authenticator app (S2-01.1).

- POST /api/admin/login {mobile, password}: an admin account with that
  password moves on to the authenticator step. Without an authenticator
  yet, the answer carries a new secret and an otpauth:// link to add it
  (enrol). Anything else is one generic refusal; repeated failures are
  blocked for otp_block_minutes after otp_max_attempts.
- POST /api/admin/mfa/verify {code}: the 6-digit code (RFC 6238, 30 s
  steps, one step of clock drift) signs the admin in; a code can't be
  used twice. Enrolment is confirmed by the first good code.
- Admin APIs need that verified session (403 mfa_required otherwise),
  so phone-code sign-in never grants admin powers.
- Customers, shops and riders never use passwords.
"""

from __future__ import annotations

import pytest
from django.test import override_settings
from django.utils import timezone

from .conftest import make_user

PASSWORD = "correct horse battery staple"


@pytest.fixture
def admin(set_settings):
    set_settings(otp_max_attempts=3, otp_block_minutes=15)
    user = make_user("admin")
    user.set_password(PASSWORD)
    user.save(update_fields=["password"])
    return user


def APIClient():  # noqa: N802 - reads like the class it builds
    from rest_framework.test import APIClient as Client

    return Client()


@pytest.fixture
def browser():
    return APIClient()


def login(browser, admin, password=PASSWORD):
    return browser.post(
        "/api/admin/login",
        {"mobile": admin.account.mobile, "password": password},
        format="json",
    )


def code_for(secret: str, offset_steps: int = 0) -> str:
    import time

    from accounts.totp import totp

    return totp(secret, int(time.time()) // 30 + offset_steps)


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_admin_must_enrol_before_access(browser, admin) -> None:
    from accounts.models import AdminAuthenticator

    started = login(browser, admin)
    assert started.status_code == 200, started.content
    body = started.json()
    assert body["next"] == "enrol"
    assert body["otpauth_url"].startswith("otpauth://totp/Openow:")
    assert browser.get("/api/admin/dashboard").status_code == 403

    verified = browser.post(
        "/api/admin/mfa/verify", {"code": code_for(body["secret"])}, format="json"
    )

    assert verified.status_code == 200, verified.content
    assert AdminAuthenticator.objects.get(user=admin).confirmed_at is not None
    assert browser.get("/api/admin/dashboard").status_code == 200


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_admin_requires_totp(browser, admin) -> None:
    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    secret = new_secret()
    AdminAuthenticator.objects.create(
        user=admin, secret=secret, confirmed_at=timezone.now()
    )

    started = login(browser, admin)
    assert started.json() == {"next": "code"}
    assert browser.get("/api/admin/dashboard").status_code == 403

    wrong = browser.post("/api/admin/mfa/verify", {"code": "000000"}, format="json")
    assert wrong.status_code == 400

    good = code_for(secret)
    assert (
        browser.post("/api/admin/mfa/verify", {"code": good}, format="json").status_code
        == 200
    )
    assert browser.get("/api/admin/dashboard").status_code == 200

    # The same code can't sign in again.
    again = APIClient()
    login(again, admin)
    assert (
        again.post("/api/admin/mfa/verify", {"code": good}, format="json").status_code
        == 400
    )


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_clock_drift_of_one_step_is_accepted(browser, admin) -> None:
    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    secret = new_secret()
    AdminAuthenticator.objects.create(
        user=admin, secret=secret, confirmed_at=timezone.now()
    )
    login(browser, admin)

    response = browser.post(
        "/api/admin/mfa/verify", {"code": code_for(secret, -1)}, format="json"
    )
    assert response.status_code == 200


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_phone_code_sign_in_is_not_enough(admin) -> None:
    client = APIClient()
    client.force_login(admin)

    response = client.get("/api/admin/dashboard")

    assert response.status_code == 403
    assert response.json()["code"] == "mfa_required"


@pytest.mark.parametrize("role", ["customer", "merchant", "rider"])
def test_only_admins_use_passwords(browser, set_settings, role) -> None:
    user = make_user(role)
    user.set_password(PASSWORD)
    user.save(update_fields=["password"])

    response = login(browser, user)

    assert response.status_code == 400
    assert response.json()["detail"] == "Wrong number or password."


def test_wrong_password_is_refused_then_blocked(browser, admin) -> None:
    for _ in range(3):
        assert login(browser, admin, "wrong").status_code == 400

    blocked = login(browser, admin)
    assert blocked.status_code == 429


def test_verify_needs_the_password_step_first(browser, set_settings) -> None:
    response = browser.post("/api/admin/mfa/verify", {"code": "123456"}, format="json")
    assert response.status_code == 400


def test_totp_matches_rfc_6238() -> None:
    """RFC 6238 appendix B (SHA-1), truncated to 6 digits."""
    import base64

    from accounts.totp import totp

    secret = base64.b32encode(b"12345678901234567890").decode()
    assert totp(secret, 59 // 30) == "287082"
    assert totp(secret, 1111111109 // 30) == "081804"
    assert totp(secret, 1234567890 // 30) == "005924"


def test_admin_login_is_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema["/api/admin/login"]["POST"] is not None
    assert schema["/api/admin/mfa/verify"]["POST"] is not None


@override_settings(ADMIN_MFA_REQUIRED=True)
def test_me_says_whether_the_admin_session_is_verified(browser, admin) -> None:
    phone_only = APIClient()
    phone_only.force_login(admin)
    assert phone_only.get("/api/auth/me").json()["mfa_verified"] is False

    body = login(browser, admin).json()
    verified = browser.post(
        "/api/admin/mfa/verify", {"code": code_for(body["secret"])}, format="json"
    )
    assert verified.json()["mfa_verified"] is True
    assert browser.get("/api/auth/me").json()["mfa_verified"] is True
