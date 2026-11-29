"""Check-in reminders and the missed-first-order pause (S2-07.1, S2-07.2).

Rules (plan 6.5):
- A shop that has not answered today's check-in gets one SMS reminder
  checkin_reminder_minutes before it opens (beat runs every few minutes).
- No answer: the store opens on its usual hours. If its first order of the
  day then goes unanswered for first_order_autopause_minutes, the store
  pauses automatically.
- Answering the check-in reopens a store paused this way.
"""

from __future__ import annotations

from datetime import datetime, time, timedelta
from decimal import Decimal
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

from .conftest import make_product, make_shop, make_user

MANILA = ZoneInfo("Asia/Manila")
MONDAY = datetime(2026, 11, 30, tzinfo=MANILA)


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    from shops import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


@pytest.fixture
def shop(area, food, set_settings):
    set_settings(checkin_reminder_minutes=30, first_order_autopause_minutes=15)
    return make_shop(area, food, hours=(time(8, 0), time(17, 0)))


def at(hour: int, minute: int = 0) -> datetime:
    return MONDAY.replace(hour=hour, minute=minute)


def test_reminder_before_opening(shop, texts) -> None:
    from shops.services import send_checkin_reminders

    send_checkin_reminders(now=at(7, 35))

    mine = [t for t in texts if t["to"] == shop.owner.account.mobile]
    assert len(mine) == 1
    assert "Are you open today" in mine[0]["message"]
    assert mine[0]["event_key"] == f"checkin:{shop.pk}:2026-11-30"


def test_no_reminder_too_early_or_after_opening(shop, texts) -> None:
    from shops.services import send_checkin_reminders

    send_checkin_reminders(now=at(7, 20))
    send_checkin_reminders(now=at(8, 5))

    assert [t for t in texts if t["to"] == shop.owner.account.mobile] == []


def test_no_reminder_once_answered_or_closed_day(shop, texts) -> None:
    from catalog.models import DailyCheckIn, StoreHours
    from shops.services import send_checkin_reminders

    DailyCheckIn.objects.create(shop=shop, date=MONDAY.date(), answer="usual")
    send_checkin_reminders(now=at(7, 40))
    assert [t for t in texts if t["to"] == shop.owner.account.mobile] == []

    DailyCheckIn.objects.filter(shop=shop).delete()
    StoreHours.objects.filter(shop=shop, day=0).update(
        closed=True, opens=None, closes=None
    )
    send_checkin_reminders(now=at(7, 40))
    assert [t for t in texts if t["to"] == shop.owner.account.mobile] == []


def place(shop):
    from orders.models import Order

    product = make_product(shop, "Adobo", "100.00")
    return Order.objects.create(
        customer=make_user("customer"),
        shop=shop,
        items_total=product.price,
        delivery_fee=Decimal("40.00"),
        service_fee=Decimal("5.00"),
        discount=Decimal("0"),
        total=Decimal("145.00"),
        bill=Decimal("200.00"),
        change=Decimal("55.00"),
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
    )


def test_unanswered_first_order_pauses_the_store(shop, texts) -> None:
    from shops.services import missed_first_order

    order = place(shop)

    assert missed_first_order(order.pk, now=order.created_at + timedelta(minutes=16))
    shop.refresh_from_db()
    assert shop.status == "paused"


def test_no_pause_when_answered_or_checked_in(shop, texts) -> None:
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn
    from orders.models import Order
    from shops.services import missed_first_order

    order = place(shop)
    Order.objects.filter(pk=order.pk).update(status="accepted")
    assert not missed_first_order(order.pk)

    second = place(shop)
    DailyCheckIn.objects.create(shop=shop, date=local_now().date(), answer="usual")
    assert not missed_first_order(second.pk)
    shop.refresh_from_db()
    assert shop.status == "approved"


def test_answering_reopens_a_store_paused_this_way(api, shop, texts) -> None:
    from shops.services import missed_first_order

    order = place(shop)
    missed_first_order(order.pk, now=order.created_at + timedelta(minutes=16))

    api(shop.owner).post("/api/merchant/checkin", {"answer": "usual"}, format="json")

    shop.refresh_from_db()
    assert shop.status == "approved"


def test_answering_does_not_reopen_other_pauses(api, shop, texts) -> None:
    from shops.services import set_shop_status

    set_shop_status(shop, "paused", "Unpaid monthly bill", by=None)
    api(shop.owner).post("/api/merchant/checkin", {"answer": "usual"}, format="json")

    shop.refresh_from_db()
    assert shop.status == "paused"


def test_placing_schedules_the_check(monkeypatch, shop) -> None:
    from orders import services
    from shops import tasks

    seen = []
    monkeypatch.setattr(
        tasks.first_order_check, "apply_async", lambda **kw: seen.append(kw)
    )
    monkeypatch.setattr(services, "_start_accept_timer", lambda order_id: None)

    order = place(shop)
    from shops.services import schedule_first_order_check

    schedule_first_order_check(order.pk)
    assert seen and seen[0]["countdown"] == 15 * 60


def test_beat_runs_the_reminders() -> None:
    from django.conf import settings

    tasks = {entry["task"] for entry in settings.CELERY_BEAT_SCHEDULE.values()}
    assert "shops.tasks.checkin_reminders" in tasks
