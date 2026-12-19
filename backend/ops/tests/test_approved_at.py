"""UI10-5: shops and riders remember when they were first approved, and
"At a glance" counts them by that time, not by sign-up."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from .conftest import make_shop, make_user


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache

    cache.clear()
    return make_user("admin")


def test_first_approval_sets_the_time_and_keeps_it(area, food) -> None:
    from catalog.models import Shop
    from riders.models import Rider

    rider = Rider.objects.create(user=make_user("rider"), area=area, status="pending")
    assert rider.approved_at is None
    rider.status = "approved"
    rider.save(update_fields=["status"])
    rider.refresh_from_db()
    first = rider.approved_at
    assert first is not None
    rider.status = "paused"
    rider.save(update_fields=["status"])
    rider.status = "approved"
    rider.save(update_fields=["status"])
    rider.refresh_from_db()
    assert rider.approved_at == first

    shop = make_shop(area, food)
    shop.refresh_from_db()
    if shop.status == Shop.Status.APPROVED:
        assert shop.approved_at is not None


def test_glance_counts_by_approval_time(api, admin, area) -> None:
    from riders.models import Rider

    old_signup = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved"
    )
    # Signed up 20 days ago, approved only 1 hour ago.
    Rider.objects.filter(pk=old_signup.pk).update(
        created_at=timezone.now() - timedelta(days=20),
        approved_at=timezone.now() - timedelta(hours=1),
    )
    body = api(admin).get("/api/admin/glance", {"period": "day"}).json()
    # Ten days ago that rider wasn't approved yet, so the series rises today.
    assert body["riders"][-1] - body["riders"][-11] >= 1


def test_backfill_uses_the_audit_time(area) -> None:
    from audit.log import record
    from audit.models import AuditLog
    from riders.backfill import backfill_approved_at
    from riders.models import Rider

    rider = Rider.objects.create(user=make_user("rider"), area=area, status="approved")
    Rider.objects.filter(pk=rider.pk).update(approved_at=None)
    from django.db import connection

    entry = record(who=None, what="rider.approved", target=rider)
    when = timezone.now() - timedelta(days=3)
    # Audit rows are read-only through the ORM; age this one directly.
    with connection.cursor() as cursor:
        cursor.execute(
            f'UPDATE {AuditLog._meta.db_table} SET "when" = %s WHERE id = %s',
            [when, entry.pk],
        )
    backfill_approved_at(Rider, "rider.approved")
    rider.refresh_from_db()
    assert abs((rider.approved_at - when).total_seconds()) < 1
