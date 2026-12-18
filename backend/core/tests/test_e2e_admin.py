"""UI36-7: e2e_admin readies admin accounts for the permanent browser tests.

- `e2e_admin prepare <session key> --role R --password P` gives the seeded
  admin a role, a password and a confirmed authenticator with a new key, and
  prints {"secret", "mobile", "account_id"}.
- `e2e_admin setup_link <mobile>` sends a test admin who hasn't set up a new
  setup link, exactly like Resend, and prints it.
Only with DEBUG or E2E_SEED_ALLOWED, and only for test numbers (+63999...).
"""

from __future__ import annotations

import json
from io import StringIO

import pytest

from core.tests.test_e2e_seed import db  # noqa: F401 - fixture


def _seed() -> dict:
    from django.core.management import call_command
    from django.test import override_settings

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_seed", stdout=out)
    return json.loads(out.getvalue().strip().splitlines()[-1])


def _run(*args) -> str:
    from django.core.management import call_command
    from django.test import override_settings

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_admin", *args, stdout=out)
    return out.getvalue().strip().splitlines()[-1]


def test_prepare_gives_role_password_and_authenticator(db) -> None:  # noqa: F811
    from accounts.models import Account, AdminAuthenticator
    from accounts.totp import matching_step, totp

    data = _seed()
    printed = json.loads(
        _run(
            "prepare",
            data["sessions"]["admin"],
            "--role",
            "finance",
            "--password",
            "a long e2e passphrase",
        )
    )
    account = Account.objects.get(pk=printed["account_id"])
    assert account.mobile == printed["mobile"]
    assert account.mobile.startswith("+63999")
    assert account.admin_access == "finance"
    assert account.user.check_password("a long e2e passphrase")
    # The seeded browser session still works after the new password.
    from django.contrib.auth import HASH_SESSION_KEY
    from django.contrib.sessions.backends.db import SessionStore

    store = SessionStore(session_key=data["sessions"]["admin"])
    assert store[HASH_SESSION_KEY] == account.user.get_session_auth_hash()
    authenticator = AdminAuthenticator.objects.get(user=account.user)
    assert authenticator.confirmed_at is not None
    import time

    code = totp(printed["secret"], int(time.time()) // 30)
    assert matching_step(authenticator.secret, code, after=0) is not None


def test_setup_link_for_a_waiting_test_admin(db) -> None:  # noqa: F811
    from django.contrib.auth import get_user_model

    from accounts.models import Account, AdminInvite

    user = get_user_model().objects.create_user(username="+639990000123")
    user.set_unusable_password()
    user.save()
    account = Account.objects.create(
        user=user, mobile="+639990000123", role="admin", admin_access="viewer"
    )
    url = _run("setup_link", "+639990000123")
    assert "/admin/setup?token=" in url
    assert (
        AdminInvite.objects.filter(account=account, used_at__isnull=True).count() == 1
    )


def test_refuses_real_numbers_and_set_up_admins(db) -> None:  # noqa: F811
    from django.contrib.auth import get_user_model
    from django.core.management.base import CommandError

    from accounts.models import Account

    real = get_user_model().objects.create_user(username="+639171230000")
    Account.objects.create(
        user=real, mobile="+639171230000", role="admin", admin_access="viewer"
    )
    with pytest.raises(CommandError):
        _run("setup_link", "+639171230000")
    done = get_user_model().objects.create_user(
        username="+639990000124", password="already set up passphrase"
    )
    Account.objects.create(
        user=done, mobile="+639990000124", role="admin", admin_access="viewer"
    )
    with pytest.raises(CommandError):
        _run("setup_link", "+639990000124")


def test_refuses_outside_test_setups(db, monkeypatch) -> None:  # noqa: F811
    from django.core.management import call_command
    from django.core.management.base import CommandError
    from django.test import override_settings

    monkeypatch.delenv("E2E_SEED_ALLOWED", raising=False)
    with override_settings(DEBUG=False), pytest.raises(CommandError):
        call_command("e2e_admin", "setup_link", "+639990000123", stdout=StringIO())
