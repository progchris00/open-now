"""UI8-2: the admin's own profile.

- A name change is recorded in the audit log (before -> after).
- An admin changing the sign-in number must first give an authenticator
  code (step-up), so a stolen session cannot take the account; it then has
  10 minutes to confirm the texted code.
"""

from __future__ import annotations

import time

import pytest

from catalog.tests.factories import make_user


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache
    from django.utils import timezone

    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    cache.clear()
    user = make_user("admin")
    AdminAuthenticator.objects.create(
        user=user, secret=new_secret(), confirmed_at=timezone.now()
    )
    return user


def code_now(user) -> str:
    from accounts.totp import totp

    return totp(user.admin_authenticator.secret, int(time.time()) // 30)


def test_name_change_is_audited(api, admin) -> None:
    from audit.models import AuditLog

    before = admin.account.name
    assert (
        api(admin)
        .patch("/api/auth/me", {"name": "Ana Cruz"}, format="json")
        .status_code
        == 200
    )
    entry = AuditLog.objects.filter(
        what="account.name_changed", target_id=str(admin.account.pk)
    ).get()
    assert entry.before == {"name": before} and entry.after == {"name": "Ana Cruz"}
    # Same name again: nothing new recorded.
    api(admin).patch("/api/auth/me", {"name": "Ana Cruz"}, format="json")
    assert (
        AuditLog.objects.filter(
            what="account.name_changed", target_id=str(admin.account.pk)
        ).count()
        == 1
    )


def test_admin_number_change_needs_the_authenticator(
    api, admin, sent_sms, mobile
) -> None:
    client = api(admin)
    missing = client.post("/api/me/mobile/code", {"mobile": mobile}, format="json")
    assert (
        missing.status_code == 403 and missing.json()["code"] == "authenticator_needed"
    )
    wrong = client.post(
        "/api/me/mobile/code",
        {"mobile": mobile, "authenticator_code": "000000"},
        format="json",
    )
    assert wrong.status_code == 403 and wrong.json()["code"] == "authenticator_wrong"

    ok = client.post(
        "/api/me/mobile/code",
        {"mobile": mobile, "authenticator_code": code_now(admin)},
        format="json",
    )
    assert ok.status_code == 200, ok.content
    reply = client.post(
        "/api/me/mobile",
        {"mobile": mobile, "code": sent_sms[-1]["code"]},
        format="json",
    )
    assert reply.status_code == 200, reply.content
    admin.account.refresh_from_db()
    assert admin.account.mobile.endswith(mobile[1:])


def test_admin_cannot_confirm_without_the_step_up(api, admin, mobile) -> None:
    reply = api(admin).post(
        "/api/me/mobile", {"mobile": mobile, "code": "123456"}, format="json"
    )
    assert reply.status_code == 403 and reply.json()["code"] == "authenticator_needed"
