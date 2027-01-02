"""UI36-4: setup links clean themselves up.

- Admin team rows waiting for setup carry link_expires_at.
- A daily job switches off admins added in the app who haven't set up 7
  days after being added (audit admin.auto_switched_off), and tells every
  active Full admin. Admins who set up, or who have a password (make_admin),
  are never touched.
- Switching such an admin back on sends them a new link.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from ops.tests.test_admin_invite_ui34 import invite
from ops.tests.test_admin_roles_ui31 import admin


@pytest.fixture
def texts(monkeypatch):
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(
        "accounts.admin_alerts._text",
        lambda **kw: sent.append((kw["to"], kw["message"])),
    )
    return sent


@pytest.fixture(autouse=True)
def clear_limits():
    from django.core.cache import cache

    cache.clear()


def _added(api, full, mobile="09175550001"):
    from accounts.models import Account

    reply = invite(api, full, mobile=mobile)
    assert reply.status_code == 201, reply.data
    return Account.objects.get(mobile=f"+63{mobile[1:]}")


def _age(account, days: int) -> None:
    from accounts.models import Account

    Account.objects.filter(pk=account.pk).update(
        created_at=timezone.now() - timedelta(days=days)
    )


def test_rows_say_when_the_link_expires(api, set_settings, texts) -> None:
    full = admin()
    new = _added(api, full)
    rows = {r["id"]: r for r in api(full).get("/api/admin/team").data}
    expires = rows[new.pk]["link_expires_at"]
    assert expires is not None
    assert rows[full.account.pk]["link_expires_at"] is None


def test_switches_off_after_seven_days(api, set_settings, texts) -> None:
    from accounts.models import Account
    from accounts.tasks import switch_off_unset_admins
    from audit.models import AuditLog
    from notifications.models import Notification

    full = admin()
    new = _added(api, full)
    _age(new, 6)
    assert switch_off_unset_admins() == 0
    _age(new, 8)
    assert switch_off_unset_admins() == 1
    new.refresh_from_db()
    assert new.status == Account.Status.DISABLED
    assert not new.user.is_active
    assert AuditLog.objects.filter(
        what="admin.auto_switched_off", target_id=str(new.pk)
    ).exists()
    note = Notification.objects.get(user=full, kind="admin_auto_switched_off")
    assert "Bea Santos" in note.title + note.body
    # Once is enough.
    assert switch_off_unset_admins() == 0


def test_never_touches_admins_who_set_up_or_have_a_password(
    api, set_settings, texts
) -> None:
    from accounts.models import Account
    from accounts.tasks import switch_off_unset_admins

    full = admin()
    old_cli_admin = admin("viewer")  # make_admin style: no invite
    _age(old_cli_admin.account, 30)
    new = _added(api, full)
    new.user.set_password("a long passphrase for setup")
    new.user.save(update_fields=["password"])
    _age(new, 30)
    assert switch_off_unset_admins() == 0
    for account in (old_cli_admin.account, new):
        account.refresh_from_db()
        assert account.status == Account.Status.ACTIVE


def test_switching_back_on_sends_a_new_link(api, set_settings, texts) -> None:
    from accounts.models import AdminInvite
    from accounts.tasks import switch_off_unset_admins

    full = admin()
    new = _added(api, full)
    _age(new, 8)
    switch_off_unset_admins()
    before = len(texts)
    reply = api(full).post(
        f"/api/admin/team/{new.pk}/status", {"active": True}, format="json"
    )
    assert reply.status_code == 200, reply.data
    assert AdminInvite.objects.filter(account=new, used_at__isnull=True).exists()
    assert any("setup" in m.lower() for _, m in texts[before:])
    assert reply.data["link_expires_at"] is not None


def test_runs_daily() -> None:
    from django.conf import settings

    job = settings.CELERY_BEAT_SCHEDULE["admin-setup-cleanup"]
    assert job["task"] == "accounts.tasks.switch_off_unset_admins"
