"""UI10-4: a rider hold ends on its own unless it was "until I restore"."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_user


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    from riders import tasks

    monkeypatch.setattr(tasks, "_text", lambda **kw: sent.append(kw))
    return sent


@pytest.fixture
def rider(area):
    from riders.models import Rider

    return Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", name="Jun"
    )


def hold(api, rider, **extra):
    return api(make_user("admin")).post(
        f"/api/admin/riders/{rider.pk}/status",
        {"status": "paused", "reason": "Low cash", **extra},
        format="json",
    )


@pytest.mark.parametrize("length,minutes", [("30m", 30), ("1h", 60), ("2h", 120)])
def test_hold_lengths_set_an_end_time(api, rider, length, minutes) -> None:
    before = timezone.now()
    reply = hold(api, rider, hold=length)
    assert reply.status_code == 200, reply.content
    rider.refresh_from_db()
    assert rider.status == "paused"
    expected = before + timedelta(minutes=minutes)
    assert abs((rider.paused_until - expected).total_seconds()) < 5
    assert reply.json()["paused_until"] is not None


def test_until_end_of_day_and_until_restored(api, rider) -> None:
    from catalog.hours import local_now

    hold(api, rider, hold="eod")
    rider.refresh_from_db()
    end = local_now().replace(hour=23, minute=59, second=0, microsecond=0)
    assert abs((rider.paused_until - end).total_seconds()) < 60
    hold(api, rider, hold="none")
    rider.refresh_from_db()
    assert rider.paused_until is None


def test_the_task_restores_only_holds_that_are_due(api, area, rider, texts) -> None:
    from audit.models import AuditLog
    from riders.models import Rider
    from riders.tasks import end_holds

    due = rider
    later = Rider.objects.create(user=make_user("rider"), area=area, status="paused")
    forever = Rider.objects.create(user=make_user("rider"), area=area, status="paused")
    Rider.objects.filter(pk=due.pk).update(
        status="paused", paused_until=timezone.now() - timedelta(minutes=1)
    )
    Rider.objects.filter(pk=later.pk).update(
        paused_until=timezone.now() + timedelta(hours=1)
    )

    assert end_holds() == 1
    due.refresh_from_db()
    later.refresh_from_db()
    forever.refresh_from_db()
    assert due.status == "approved" and due.paused_until is None and due.online is False
    assert later.status == "paused" and forever.status == "paused"
    assert AuditLog.objects.filter(
        what="rider.hold_ended", target_id=str(due.pk)
    ).exists()
    assert len(texts) == 1 and texts[0]["to"] == due.user.account.mobile


def test_restoring_by_hand_clears_the_end_time(api, rider) -> None:
    hold(api, rider, hold="2h")
    api(make_user("admin")).post(
        f"/api/admin/riders/{rider.pk}/status",
        {"status": "approved", "reason": "Back"},
        format="json",
    )
    rider.refresh_from_db()
    assert rider.status == "approved" and rider.paused_until is None


def test_the_task_runs_every_five_minutes() -> None:
    from django.conf import settings

    entry = next(
        e
        for e in settings.CELERY_BEAT_SCHEDULE.values()
        if e["task"] == "riders.tasks.end_holds"
    )
    assert str(entry["schedule"]._orig_minute) == "*/5"
