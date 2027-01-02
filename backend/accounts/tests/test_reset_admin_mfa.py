"""An admin who lost the authenticator phone can be reset (audit R4/M5).

    python manage.py reset_admin_mfa <mobile>

Removes the admin's authenticator so the next sign-in sets up a new one,
signs that admin out everywhere (their sessions end), and records it in the
audit log. Only for admin accounts.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.utils import timezone

from .conftest import make_user


@pytest.fixture
def admin(set_settings):
    from accounts.models import AdminAuthenticator
    from accounts.totp import new_secret

    user = make_user("admin")
    AdminAuthenticator.objects.create(
        user=user, secret=new_secret(), confirmed_at=timezone.now(), last_step=7
    )
    return user


def signed_in_session(user) -> str:
    from django.contrib.auth import BACKEND_SESSION_KEY, HASH_SESSION_KEY, SESSION_KEY
    from django.contrib.sessions.backends.db import SessionStore

    store = SessionStore()
    store[SESSION_KEY] = str(user.pk)
    store[BACKEND_SESSION_KEY] = "django.contrib.auth.backends.ModelBackend"
    store[HASH_SESSION_KEY] = user.get_session_auth_hash()
    store.create()
    return store.session_key


def test_reset_lets_the_admin_set_up_a_new_authenticator(admin) -> None:
    from django.core.management import call_command

    from accounts.models import AdminAuthenticator
    from audit.models import AuditLog

    out = StringIO()
    call_command("reset_admin_mfa", admin.account.mobile, stdout=out)

    assert not AdminAuthenticator.objects.filter(user=admin).exists()
    assert "set up a new authenticator" in out.getvalue()
    assert AuditLog.objects.filter(what="admin.mfa_reset").exists()


def test_reset_signs_the_admin_out_everywhere(admin) -> None:
    from django.contrib.sessions.models import Session
    from django.core.management import call_command

    key = signed_in_session(admin)
    other = signed_in_session(make_user("customer"))

    call_command("reset_admin_mfa", admin.account.mobile, stdout=StringIO())

    assert not Session.objects.filter(session_key=key).exists()
    assert Session.objects.filter(session_key=other).exists()


def test_next_sign_in_enrols_again(admin, api_client_factory=None) -> None:
    from django.core.management import call_command
    from rest_framework.test import APIClient

    admin.set_password("Reset-test-pass-2026!")
    admin.save(update_fields=["password"])
    call_command("reset_admin_mfa", admin.account.mobile, stdout=StringIO())

    reply = APIClient().post(
        "/api/admin/login",
        {"mobile": admin.account.mobile, "password": "Reset-test-pass-2026!"},
        format="json",
    )

    assert reply.json()["next"] == "enrol"


def test_only_admins(set_settings) -> None:
    from django.core.management import call_command
    from django.core.management.base import CommandError

    customer = make_user("customer")

    with pytest.raises(CommandError, match="not an admin"):
        call_command("reset_admin_mfa", customer.account.mobile, stdout=StringIO())


def test_unknown_number(set_settings) -> None:
    from django.core.management import call_command
    from django.core.management.base import CommandError

    with pytest.raises(CommandError):
        call_command("reset_admin_mfa", "09170000000", stdout=StringIO())
