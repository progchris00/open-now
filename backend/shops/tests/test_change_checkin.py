"""Change today's check-in answer, undo "Closed today" (M2).

- Today's answer can be changed (any answer to any other) and every change is
  audited; customers see the new status at once.
- Today's answer can be changed at any hour; there is no lock time.
- Closing while the shop has accepted orders today is refused
  (409 checkin_has_orders): finish them first. Reopening is always allowed.
"""

from __future__ import annotations

from datetime import datetime, time
from decimal import Decimal
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

from .conftest import make_shop, make_user

MANILA = ZoneInfo("Asia/Manila")
MONDAY = datetime(2026, 11, 30, tzinfo=MANILA)


def at(hour: int, minute: int = 0) -> datetime:
    return MONDAY.replace(hour=hour, minute=minute)


@pytest.fixture
def shop(area, food, set_settings):
    return make_shop(
        area, food, owner=make_user("merchant"), hours=(time(8, 0), time(17, 0))
    )


def answer(shop, kind, now, **extra):
    from shops.services import CheckInAnswer, check_in

    return check_in(shop, CheckInAnswer(answer=kind, **extra), by=shop.owner, now=now)


CLOSED = {"reason": "personal", "message": "Closed"}


def test_undo_closed_today(shop) -> None:
    from audit.models import AuditLog
    from catalog.services import orderable_shop

    answer(shop, "closed", at(7, 0), **CLOSED)
    answer(shop, "usual", at(9, 0))

    assert shop.checkins.get(date=MONDAY.date()).answer == "usual"
    assert (
        AuditLog.objects.filter(what="shop.checked_in", target_id=str(shop.pk)).count()
        == 2
    )
    assert orderable_shop(shop, now=at(9, 5))


def test_the_answer_can_change_late_at_night(shop) -> None:
    answer(shop, "usual", at(7, 0))
    answer(shop, "closed", at(20, 0), **CLOSED)
    answer(shop, "usual", at(23, 30))

    assert shop.checkins.get(date=MONDAY.date()).answer == "usual"


def test_closing_with_accepted_orders_is_refused(shop) -> None:
    from orders.models import Order
    from shops.services import CheckInError

    answer(shop, "usual", at(7, 0))
    order = Order.objects.create(
        customer=make_user("customer"),
        shop=shop,
        status="accepted",
        items_total=Decimal("100"),
        delivery_fee=Decimal("40"),
        service_fee=Decimal("5"),
        discount=Decimal("0"),
        total=Decimal("145"),
        bill=Decimal("200"),
        change=Decimal("55"),
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
    )
    Order.objects.filter(pk=order.pk).update(created_at=at(10, 0))

    with pytest.raises(CheckInError) as refused:
        answer(shop, "closed", at(11, 0), **CLOSED)
    assert refused.value.code == "checkin_has_orders"


def test_the_api_has_no_lock(api, shop) -> None:
    url = "/api/merchant/checkin"
    api(shop.owner).post(url, {"answer": "usual"}, format="json")

    today = api(shop.owner).get(url).json()
    assert "locked" not in today and "change_until" not in today

    reply = api(shop.owner).post(
        url, {"answer": "usual", "change_reason": "Changed plans"}, format="json"
    )
    assert reply.status_code == 200, reply.content


def test_changing_the_answer_needs_a_reason(api, shop, set_settings) -> None:
    """M9: a changed check-in answer needs a reason (the first does not)."""
    url = "/api/merchant/checkin"
    owner = api(shop.owner)
    assert owner.post(url, {"answer": "usual"}, format="json").status_code == 200
    refused = owner.post(url, {"answer": "closed", "reason": "repairs"}, format="json")
    assert refused.status_code == 400
    changed = owner.post(
        url,
        {"answer": "closed", "reason": "repairs", "change_reason": "Tapped by mistake"},
        format="json",
    )
    assert changed.status_code == 200, changed.content
