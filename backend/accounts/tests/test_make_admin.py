"""The make_admin command gives a number an admin account."""

from __future__ import annotations

from io import StringIO

import pytest


def test_make_admin_creates_or_promotes(set_settings, mobile) -> None:
    from django.core.management import call_command

    from accounts.models import Account
    from audit.models import AuditLog

    out = StringIO()
    call_command("make_admin", mobile, stdout=out)

    account = Account.objects.get(mobile="+63" + mobile[1:])
    assert account.role == "admin"
    assert "is now an admin" in out.getvalue()
    assert AuditLog.objects.filter(
        what="account.made_admin", target_id=str(account.pk)
    ).exists()

    call_command("make_admin", mobile, stdout=StringIO())
    assert Account.objects.filter(mobile="+63" + mobile[1:]).count() == 1


def test_make_admin_refuses_a_bad_number(set_settings) -> None:
    from django.core.management import CommandError, call_command

    with pytest.raises(CommandError):
        call_command("make_admin", "12345")
