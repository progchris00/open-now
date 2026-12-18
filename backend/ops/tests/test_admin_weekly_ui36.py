"""UI36-8: every Monday at 08:00 Manila, owners (and Full admins who turn it
on) get a summary of the last 7 days of admin changes: a notification, and a
short text when something happened. A quiet week is a notification only.
Other roles never get it, even if they turn it on."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from ops.tests.test_admin_roles_ui31 import admin


@pytest.fixture
def texts(monkeypatch):
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(
        "accounts.admin_alerts._text",
        lambda **kw: sent.append((kw["to"], kw["message"])),
    )
    return sent


@pytest.fixture
def owner(set_settings):
    user = admin()
    user.account.is_owner = True
    user.account.save(update_fields=["is_owner"])
    return user


def _week_of_changes(by) -> None:
    from accounts.models import AdminSignInAttempt
    from audit.log import record

    target = admin("viewer").account
    record(who=by, what="admin.invited", target=target)
    record(who=by, what="admin.invited", target=target)
    record(who=by, what="admin.access_changed", target=target)
    record(who=by, what="admin.switched_off", target=target)
    record(who=by, what="admin.mfa_reset_by_owner", target=target)
    for _ in range(3):
        AdminSignInAttempt.objects.create(mobile="+639170000001", ok=False)
    # Older than a week: not counted.
    old = record(who=by, what="admin.invited", target=target)
    type(old).objects.filter(pk=old.pk).update(when=timezone.now() - timedelta(days=8))


def test_summary_counts_the_last_seven_days(owner, texts) -> None:
    from accounts.admin_weekly import summary

    _week_of_changes(owner)
    got = summary()
    assert got["added"] == 2
    assert got["role_changes"] == 1
    assert got["switched_off"] == 1
    assert got["owner_resets"] == 1
    assert got["failed_sign_ins"] >= 3
    assert got["top_failed"][0] == "+639170000001"


def test_owner_gets_a_notification_and_a_text(owner, texts) -> None:
    from accounts.admin_weekly import send_weekly
    from notifications.models import Notification

    _week_of_changes(owner)
    send_weekly()
    note = Notification.objects.get(user=owner, kind="admin_weekly")
    assert "2 admins added" in note.body
    assert note.link.startswith("/admin/audit?start=")
    mine = [m for to, m in texts if to == owner.account.mobile]
    assert len(mine) == 1
    assert mine[0].startswith("Openow admin weekly: 2 admins added, 1 role change")


def test_full_admins_only_when_they_turn_it_on(owner, texts) -> None:
    from accounts.admin_alerts import save_alerts
    from accounts.admin_weekly import send_weekly
    from notifications.models import Notification

    quiet_full, keen_full, keen_viewer = admin(), admin(), admin("viewer")
    save_alerts(keen_full, {"weekly_summary": True})
    save_alerts(keen_viewer, {"weekly_summary": True})
    _week_of_changes(owner)
    send_weekly()
    got = set(
        Notification.objects.filter(kind="admin_weekly").values_list(
            "user_id", flat=True
        )
    )
    assert owner.pk in got and keen_full.pk in got
    assert quiet_full.pk not in got and keen_viewer.pk not in got


def test_a_quiet_week_is_a_notification_only(owner, texts) -> None:
    from accounts.admin_weekly import send_weekly
    from accounts.models import AdminSignInAttempt
    from audit.models import AuditLog
    from notifications.models import Notification

    AuditLog.objects.filter(what__startswith="admin.").delete()
    AdminSignInAttempt.objects.filter(ok=False).delete()
    send_weekly()
    note = Notification.objects.get(user=owner, kind="admin_weekly")
    assert note.title == "Admin weekly: all quiet"
    assert not [m for to, m in texts if to == owner.account.mobile]


def test_once_a_week(owner, texts) -> None:
    from accounts.admin_weekly import send_weekly
    from notifications.models import Notification

    _week_of_changes(owner)
    send_weekly()
    send_weekly()
    assert Notification.objects.filter(user=owner, kind="admin_weekly").count() == 1
    assert len([m for to, m in texts if to == owner.account.mobile]) == 1


def test_alerts_carry_the_choice(api, owner) -> None:
    other = admin()
    assert api(owner).get("/api/admin/security/alerts").data["weekly_summary"] is True
    assert api(other).get("/api/admin/security/alerts").data["weekly_summary"] is False
    # An older screen that sends only the first two still works.
    reply = api(other).put(
        "/api/admin/security/alerts",
        {"new_device": True, "failed_tries": False},
        format="json",
    )
    assert reply.status_code == 200
    assert reply.data["weekly_summary"] is False


def test_runs_monday_morning() -> None:
    from django.conf import settings

    job = settings.CELERY_BEAT_SCHEDULE["admin-weekly-summary"]
    assert job["task"] == "accounts.tasks.send_admin_weekly"
    assert job["schedule"].hour == {8} and job["schedule"].day_of_week == {1}
