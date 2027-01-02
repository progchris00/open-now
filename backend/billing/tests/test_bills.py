"""Monthly bills (S3-15.1) and bill payments with the unpaid pause (S4-05.1).

Rules (plan 8.1, 8.5):
- Each shop's bill for a month = the subscription (subscription_monthly;
  nothing for the first free_months, counted from the month the shop
  joined) + the service fee of every order delivered that month.
- Bills are made on the 1st for the month before, once per shop and month,
  and the shop is texted. They are due bill_grace_days after the month ends.
- An admin records the cash payment with the receipt number and the area
  coordinator; a paid bill is closed. Payments are never edited.
- Unpaid after the due date, the store pauses; orders already placed still
  finish. Paying it reopens a store paused for the bill.
- The merchant sees their bills and the current month so far.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
from decimal import Decimal
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

from .conftest import make_shop, make_user

MANILA = ZoneInfo("Asia/Manila")
NOVEMBER = date(2026, 11, 1)


@pytest.fixture
def texts(monkeypatch):
    sent: list[dict] = []
    from billing import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


@pytest.fixture
def bill_settings(set_settings):
    set_settings(
        subscription_monthly=299,
        free_months=1,
        bill_grace_days=7,
        service_fee_per_order=5,
    )


def shop_joined(area, food, joined: datetime):
    from catalog.models import Shop

    shop = make_shop(area, food)
    Shop.objects.filter(pk=shop.pk).update(created_at=joined)
    shop.refresh_from_db()
    return shop


def delivered_order(shop, when: datetime, fee="5.00"):
    from orders.models import Order, OrderStatusHistory

    order = Order.objects.create(
        customer=make_user("customer"),
        shop=shop,
        status="delivered",
        items_total=Decimal("100.00"),
        delivery_fee=Decimal("40.00"),
        service_fee=Decimal(fee),
        discount=Decimal("0"),
        total=Decimal("100.00") + Decimal("40.00") + Decimal(fee),
        bill=Decimal("200.00"),
        change=Decimal("200.00") - Decimal("145.00") - (Decimal(fee) - Decimal("5.00")),
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
    )
    OrderStatusHistory.objects.create(order=order, status="delivered")
    OrderStatusHistory.objects.filter(order=order).update(changed_at=when)
    return order


def at(day: int, month=11, year=2026) -> datetime:
    return datetime(year, month, day, 12, tzinfo=MANILA)


def test_bill_is_subscription_plus_fees(area, food, bill_settings, texts) -> None:
    from billing.services import create_bills

    shop = shop_joined(area, food, at(1, month=9))
    for day in (3, 15, 30):
        delivered_order(shop, at(day))
    delivered_order(shop, at(1, month=12))  # next month: not on this bill

    bill = next(b for b in create_bills(NOVEMBER) if b.shop_id == shop.pk)

    assert bill.subscription == Decimal("299.00")
    assert bill.delivered_orders == 3
    assert bill.fees == Decimal("15.00")
    assert bill.total == Decimal("314.00")
    assert bill.due_date == date(2026, 12, 8)
    assert bill.status == "open"
    assert any(t["to"] == shop.owner.account.mobile for t in texts)


def test_first_month_free(area, food, bill_settings, texts) -> None:
    from billing.services import create_bills

    shop = shop_joined(area, food, at(10))
    delivered_order(shop, at(20))

    bill = next(b for b in create_bills(NOVEMBER) if b.shop_id == shop.pk)
    assert bill.subscription == Decimal("0.00")
    assert bill.total == Decimal("5.00")


def test_bills_are_made_once(area, food, bill_settings, texts) -> None:
    from billing.models import MonthlyBill
    from billing.services import create_bills

    shop = shop_joined(area, food, at(1, month=9))
    create_bills(NOVEMBER)
    create_bills(NOVEMBER)

    assert MonthlyBill.objects.filter(shop=shop, month=NOVEMBER).count() == 1


def test_shops_joined_after_the_month_get_no_bill(
    area, food, bill_settings, texts
) -> None:
    from billing.services import create_bills

    shop = shop_joined(area, food, at(2, month=12))

    assert all(b.shop_id != shop.pk for b in create_bills(NOVEMBER))


def test_payment_closes_the_bill_and_is_audited(
    api, area, food, bill_settings, texts
) -> None:
    from audit.models import AuditLog
    from billing.services import create_bills

    shop = shop_joined(area, food, at(1, month=9))
    bill = next(b for b in create_bills(NOVEMBER) if b.shop_id == shop.pk)
    admin = make_user("admin")

    response = api(admin).post(
        f"/api/admin/bills/{bill.pk}/payments",
        {"amount": "299.00", "receipt_number": "OR-0001", "coordinator": "Ana"},
        format="json",
    )

    assert response.status_code == 201, response.content
    bill.refresh_from_db()
    assert bill.status == "paid"
    assert AuditLog.objects.filter(what="bill.paid", target_id=str(bill.pk)).exists()


def test_partial_payment_keeps_it_open(api, area, food, bill_settings, texts) -> None:
    from billing.services import create_bills

    shop = shop_joined(area, food, at(1, month=9))
    bill = next(b for b in create_bills(NOVEMBER) if b.shop_id == shop.pk)

    api(make_user("admin")).post(
        f"/api/admin/bills/{bill.pk}/payments",
        {"amount": "100.00", "receipt_number": "OR-0002", "coordinator": "Ana"},
        format="json",
    )

    bill.refresh_from_db()
    assert bill.status == "open"
    assert bill.balance == Decimal("199.00")


def test_unpaid_after_the_due_date_pauses_the_store(
    area, food, bill_settings, texts
) -> None:
    from billing.services import create_bills, pause_unpaid

    shop = shop_joined(area, food, at(1, month=9))
    bill = next(b for b in create_bills(NOVEMBER) if b.shop_id == shop.pk)

    pause_unpaid(today=bill.due_date)
    shop.refresh_from_db()
    assert shop.status == "approved"

    pause_unpaid(today=bill.due_date + timedelta(days=1))
    shop.refresh_from_db()
    assert shop.status == "paused"


def test_paying_reopens_a_store_paused_for_the_bill(
    api, area, food, bill_settings, texts
) -> None:
    from billing.services import create_bills, pause_unpaid

    shop = shop_joined(area, food, at(1, month=9))
    bill = next(b for b in create_bills(NOVEMBER) if b.shop_id == shop.pk)
    pause_unpaid(today=bill.due_date + timedelta(days=1))

    api(make_user("admin")).post(
        f"/api/admin/bills/{bill.pk}/payments",
        {"amount": str(bill.total), "receipt_number": "OR-9", "coordinator": "Ana"},
        format="json",
    )

    shop.refresh_from_db()
    assert shop.status == "approved"


def test_merchant_sees_bills_and_this_month(
    api, area, food, bill_settings, texts
) -> None:
    from billing.services import create_bills

    shop = shop_joined(area, food, at(1, month=9))
    create_bills(NOVEMBER)

    body = api(shop.owner).get("/api/merchant/bills").json()

    assert body["bills"][0]["month"] == "2026-11-01"
    assert body["bills"][0]["total"] == "299.00"
    assert "this_month" in body and "delivered_orders" in body["this_month"]


def test_other_roles_cannot_record_payments(
    api, area, food, bill_settings, texts
) -> None:
    from billing.services import create_bills

    shop = shop_joined(area, food, at(1, month=9))
    bill = next(b for b in create_bills(NOVEMBER) if b.shop_id == shop.pk)

    response = api(shop.owner).post(
        f"/api/admin/bills/{bill.pk}/payments",
        {"amount": "1", "receipt_number": "x", "coordinator": "y"},
        format="json",
    )
    assert response.status_code == 403


def test_admin_lists_bills(api, area, food, bill_settings, texts) -> None:
    from billing.services import create_bills

    shop = shop_joined(area, food, at(1, month=9))
    create_bills(NOVEMBER)

    rows = api(make_user("admin")).get("/api/admin/bills?month=2026-11-01").json()
    assert shop.pk in [row["shop"] for row in rows]


def test_beat_runs_the_bill_jobs() -> None:
    from django.conf import settings

    tasks = {entry["task"] for entry in settings.CELERY_BEAT_SCHEDULE.values()}
    assert {
        "billing.tasks.make_monthly_bills",
        "billing.tasks.pause_unpaid_stores",
    } <= tasks
