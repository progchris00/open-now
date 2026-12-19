"""UI39-4: a rider's own finished orders, filtered on the server.

Finished means delivered, failed or not collected ("returned" covers the
last two). Dates default to this month and span at most 93 days (the same
rule as earnings). Pages of 20, newest first, with a `before` cursor.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from django.db.models import Q, Sum

from cash.models import CashRecord
from orders.models import Order

from .earnings import EarningsError, _window, range_of
from .models import Rider

PAGE = 20
RETURNED = (Order.Status.FAILED, Order.Status.NOT_COLLECTED)
FINISHED = (Order.Status.DELIVERED, *RETURNED)
STATUSES = {"delivered": (Order.Status.DELIVERED,), "returned": RETURNED}
PAYMENTS = {
    "cash": Order.PaymentMethod.CASH_ON_DELIVERY,
    "cod": Order.PaymentMethod.CASH_ON_DELIVERY,
    "online": Order.PaymentMethod.ONLINE,
}

__all__ = ["EarningsError", "PAGE", "detail_of", "history"]


def _filtered(
    rider: Rider,
    *,
    status: str,
    start: date | None,
    end: date | None,
    payment: str,
    q: str,
):
    first, last = range_of(start, end)
    since, until = _window(first, last)
    rows = Order.objects.filter(
        rider=rider,
        status__in=STATUSES.get(status, FINISHED),
        created_at__gte=since,
        created_at__lt=until,
    )
    if payment in PAYMENTS:
        rows = rows.filter(payment_method=PAYMENTS[payment])
    q = q.strip()
    if q:
        number = q.lstrip("#")
        rows = rows.filter(
            Q(shop__name__icontains=q)
            | (Q(pk=int(number)) if number.isdigit() else Q())
        )
    return rows


def history(
    rider: Rider,
    *,
    status="",
    start=None,
    end=None,
    payment="",
    q="",
    before: int | None = None,
) -> dict:
    rows = _filtered(rider, status=status, start=start, end=end, payment=payment, q=q)
    totals = rows.aggregate(
        fees=Sum("delivery_fee", filter=Q(status=Order.Status.DELIVERED)),
    )
    count = rows.count()
    page_rows = rows.select_related("shop")
    if before:
        page_rows = page_rows.filter(pk__lt=before)
    page = list(page_rows.order_by("-pk")[: PAGE + 1])
    more = len(page) > PAGE
    page = page[:PAGE]
    return {
        "results": page,
        "next_before": page[-1].pk if more else None,
        "totals": {"orders": count, "fees": f"{totals['fees'] or Decimal('0'):.2f}"},
    }


def detail_of(rider: Rider, order_id: int) -> Order:
    """The order with its timeline; Order.DoesNotExist when it isn't theirs."""
    order = (
        Order.objects.select_related("shop")
        .prefetch_related("status_history")
        .get(pk=order_id, rider=rider, status__in=FINISHED)
    )
    order.return_fee = CashRecord.objects.filter(
        order=order, type=CashRecord.Type.RETURN_FEE, to_party=CashRecord.Party.RIDER
    ).aggregate(total=Sum("amount"))["total"] or Decimal("0")
    return order
