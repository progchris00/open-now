"""Monthly bills (S3-15.1) and payments with the unpaid pause (S4-05.1).

create_bills     on the 1st, for the month before: subscription (free
                 for the first free_months from the month the shop
                 joined) + the service fee of every order delivered that
                 month; due bill_grace_days after the month ends
record_payment   cash handed to the coordinator, with the receipt
pause_unpaid     after the due date, an unpaid shop pauses; paying
                 reopens a shop paused for its bill
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import transaction
from django.db.models import Sum

from audit.log import record
from catalog.hours import local_now
from catalog.models import Shop
from orders.models import Order, OrderStatusHistory
from settings_store.cache import get_setting

from .models import BillPayment, MonthlyBill

BILL_READY_TEMPLATE = "bill_ready"
UNPAID_REASON = "Unpaid monthly bill"
CENTAVO = Decimal("0.01")


def queue_sms(*, to: str, message: str, event_key: str, template: str) -> None:
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template=template, message=message
        ),
        robust=True,
    )


def next_month(month: date) -> date:
    return date(month.year + month.month // 12, month.month % 12 + 1, 1)


def months_between(start: date, month: date) -> int:
    return (month.year - start.year) * 12 + month.month - start.month


def _bounds(month: date) -> tuple[datetime, datetime]:
    zone = ZoneInfo(settings.TIME_ZONE)
    start = datetime.combine(month, time.min, tzinfo=zone)
    return start, datetime.combine(next_month(month), time.min, tzinfo=zone)


@dataclass(frozen=True)
class Usage:
    delivered_orders: int
    fees: Decimal


def usage(shop: Shop, month: date) -> Usage:
    """Orders delivered in the month and their service fees."""
    start, end = _bounds(month)
    delivered = OrderStatusHistory.objects.filter(
        order__shop=shop,
        status=Order.Status.DELIVERED,
        changed_at__gte=start,
        changed_at__lt=end,
    ).values("order_id")
    orders = Order.objects.filter(pk__in=delivered)
    fees = orders.aggregate(total=Sum("service_fee"))["total"] or Decimal("0")
    return Usage(delivered_orders=orders.count(), fees=fees.quantize(CENTAVO))


def subscription_for(shop: Shop, month: date) -> Decimal:
    joined = local_now(shop.created_at).date().replace(day=1)
    if months_between(joined, month) < int(get_setting("free_months")):
        return Decimal("0.00")
    return Decimal(str(get_setting("subscription_monthly"))).quantize(CENTAVO)


@transaction.atomic
def create_bills(month: date) -> list[MonthlyBill]:
    """Make each shop's bill for `month` (idempotent). Returns the bills."""
    _, end = _bounds(month)
    due = next_month(month) + timedelta(days=int(get_setting("bill_grace_days")))
    bills = []
    shops = Shop.objects.filter(created_at__lt=end).select_related("owner__account")
    for shop in shops:
        existing = MonthlyBill.objects.filter(shop=shop, month=month).first()
        if existing is not None:
            bills.append(existing)
            continue
        used = usage(shop, month)
        subscription = subscription_for(shop, month)
        bill = MonthlyBill.objects.create(
            shop=shop,
            month=month,
            subscription=subscription,
            delivered_orders=used.delivered_orders,
            fees=used.fees,
            total=subscription + used.fees,
            due_date=due,
        )
        record(
            who=None,
            what="bill.created",
            target=bill,
            after={"total": str(bill.total), "due": str(due)},
        )
        if bill.total > 0:
            queue_sms(
                to=shop.owner.account.mobile,
                message=(
                    f"Openow: {shop.name}'s bill for {month:%B %Y} is "
                    f"₱{bill.total:,.2f}, due {due:%b %d}. Pay the area coordinator "
                    "in cash and keep the receipt."
                ),
                event_key=f"bill:{bill.pk}:ready",
                template=BILL_READY_TEMPLATE,
            )
        bills.append(bill)
    return bills


@transaction.atomic
def record_payment(
    bill: MonthlyBill, *, amount: Decimal, receipt_number: str, coordinator: str, by
) -> BillPayment:
    bill = MonthlyBill.objects.select_for_update().get(pk=bill.pk)
    payment = BillPayment.objects.create(
        bill=bill,
        amount=amount,
        receipt_number=receipt_number,
        coordinator=coordinator,
        recorded_by=by,
    )
    record(
        who=by,
        what="bill.payment_recorded",
        target=bill,
        after={"amount": str(amount), "receipt": receipt_number},
    )
    if bill.paid >= bill.total and bill.status != MonthlyBill.Status.PAID:
        bill.status = MonthlyBill.Status.PAID
        bill.save(update_fields=["status"])
        record(who=by, what="bill.paid", target=bill)
        _reopen_if_paused_for_bills(bill.shop, by=by)
    return payment


def _reopen_if_paused_for_bills(shop: Shop, *, by) -> None:
    from shops.services import set_shop_status

    still_unpaid = MonthlyBill.objects.filter(
        shop=shop, status=MonthlyBill.Status.OPEN, due_date__lt=local_now().date()
    ).exists()
    paused_for_bill = shop.status == Shop.Status.PAUSED and record_says_bill(shop)
    if paused_for_bill and not still_unpaid:
        set_shop_status(shop, Shop.Status.APPROVED, "Monthly bill paid", by=by)


def record_says_bill(shop: Shop) -> bool:
    from audit.models import AuditLog

    last = (
        AuditLog.objects.filter(
            what="shop.status_changed",
            target_type="catalog.shop",
            target_id=str(shop.pk),
        )
        .order_by("-pk")
        .first()
    )
    return bool(last and (last.after or {}).get("reason") == UNPAID_REASON)


def pause_unpaid(today: date | None = None) -> list[Shop]:
    """Pause every approved shop with a bill unpaid past its due date."""
    from shops.services import set_shop_status

    today = today or local_now().date()
    overdue = MonthlyBill.objects.filter(
        status=MonthlyBill.Status.OPEN, due_date__lt=today
    ).values("shop_id")
    paused = []
    for shop in Shop.objects.filter(pk__in=overdue, status=Shop.Status.APPROVED):
        set_shop_status(shop, Shop.Status.PAUSED, UNPAID_REASON, by=None)
        paused.append(shop)
    return paused
