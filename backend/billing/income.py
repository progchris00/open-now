"""AD3: each shop's income from Openow orders in a month.

Income is the items total after discounts, without the delivery fee (the
rider's) and the service fee (Openow's, already in the bill). Only orders
delivered in the month count, worked out with database aggregates.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from django.db.models import Count, DecimalField, F, Q, Sum, Value
from django.db.models.functions import Coalesce

from catalog.hours import local_now
from orders.models import Order, OrderStatusHistory

from .models import MonthlyBill
from .services import _bounds, next_month

ZERO = Decimal("0.00")
MONEY = DecimalField(max_digits=12, decimal_places=2)


def last_full_month() -> date:
    this = local_now().date().replace(day=1)
    return date(this.year - (this.month == 1), (this.month - 2) % 12 + 1, 1)


def delivered_in(month: date, shop_id: int | None = None):
    start, end = _bounds(month)
    history = OrderStatusHistory.objects.filter(
        status=Order.Status.DELIVERED, changed_at__gte=start, changed_at__lt=end
    )
    if shop_id is not None:
        history = history.filter(order__shop_id=shop_id)
    return Order.objects.filter(
        pk__in=history.values("order_id"), status=Order.Status.DELIVERED
    )


def _sum(expression, condition=None):
    return Coalesce(Sum(expression, filter=condition), Value(ZERO), output_field=MONEY)


def income_rows(month: date) -> dict:
    net = F("items_total") - F("discount")
    online = Q(payment_method=Order.PaymentMethod.ONLINE)
    per_shop = (
        delivered_in(month)
        .values("shop_id", "shop__name")
        .annotate(
            delivered_orders=Count("pk"),
            income=_sum(net),
            discounts=_sum("discount"),
            online_income=_sum(net, online),
            cash_income=_sum(net, ~online),
            service_fees=_sum("service_fee"),
        )
        .order_by("shop__name")
    )
    bills = {bill.shop_id: bill for bill in MonthlyBill.objects.filter(month=month)}
    today = local_now().date()
    rows = []
    for row in per_shop:
        bill = bills.get(row["shop_id"])
        status = None
        if bill:
            status = bill.status
            if bill.status == MonthlyBill.Status.OPEN and bill.due_date < today:
                status = "overdue"
        rows.append(
            {
                "shop_id": row["shop_id"],
                "shop_name": row["shop__name"],
                "delivered_orders": row["delivered_orders"],
                "income": row["income"],
                "discounts": row["discounts"],
                "online_income": row["online_income"],
                "cash_income": row["cash_income"],
                "fees_owed": bill.total if bill else row["service_fees"],
                "bill_id": bill.pk if bill else None,
                "bill_status": status,
                "due_date": bill.due_date if bill else None,
            }
        )
    keys = ("income", "discounts", "online_income", "cash_income", "fees_owed")
    totals = {key: sum((row[key] for row in rows), ZERO) for key in keys}
    totals["delivered_orders"] = sum(row["delivered_orders"] for row in rows)
    # UI22-2: the month's bills for the tiles (every bill of the month, paid
    # amounts summed in the database).
    month_bills = MonthlyBill.objects.filter(month=month).annotate(
        paid_sum=_sum("payments__amount")
    )
    billed = collected = still_open = ZERO
    counts = {"open": 0, "overdue": 0, "paid": 0}
    for b in month_bills:
        billed += b.total
        collected += b.paid_sum
        state = b.status
        if b.status == MonthlyBill.Status.OPEN:
            still_open += b.total - b.paid_sum
            if b.due_date < today:
                state = "overdue"
        counts[state] = counts.get(state, 0) + 1
    totals.update(
        billed=billed,
        collected=collected,
        still_open=still_open,
        shops_billed=len(month_bills),
        overdue_count=counts["overdue"],
        open_count=counts["open"],
        paid_count=counts["paid"],
    )
    return {
        "month": month,
        "so_far": next_month(month) > today,
        "rows": rows,
        "totals": totals,
    }


def shop_orders(month: date, shop_id: int):
    return delivered_in(month, shop_id).order_by("created_at", "pk")
