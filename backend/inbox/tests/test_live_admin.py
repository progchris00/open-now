"""UI20-3: admins' pages refresh at once when orders, applications or
check-ins change (hints on the admins' channel, after commit)."""

from __future__ import annotations

import pytest

from .conftest import make_shop


@pytest.fixture
def published(monkeypatch):
    import core.events as events

    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(events.transaction, "on_commit", lambda fn, robust=True: fn())
    monkeypatch.setattr(
        events, "_send", lambda channel, kind: sent.append((channel, kind))
    )
    return sent


def test_shops_and_checkins_publish(area, food, published, set_settings) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn

    shop = make_shop(area, food, name="Kape")
    assert ("admins", "approvals") in published
    published.clear()
    DailyCheckIn.objects.create(shop=shop, date=local_now().date(), answer="open")
    assert ("admins", "checkins") in published


def test_order_changes_publish(area, food, published, set_settings) -> None:
    from django.db.models.signals import post_save

    from orders.models import Order

    shop = make_shop(area, food, name="Kape")
    published.clear()
    post_save.send(sender=Order, instance=Order(shop=shop), created=True)
    assert published == [("admins", "orders")]


def test_new_activity_and_complaints_publish_ui31(published, rollback) -> None:
    from django.contrib.auth import get_user_model
    from django.db.models.signals import post_save

    from audit.log import record
    from support.models import Complaint

    user = get_user_model().objects.create_user(username="ui31-live")
    published.clear()
    record(who=user, what="cash.record", target=user, after={"x": 1})
    assert ("admins", "activity") in published

    published.clear()
    post_save.send(sender=Complaint, instance=None, created=True)
    assert ("admins", "activity") in published
