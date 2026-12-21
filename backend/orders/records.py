"""The merchant's Records page (M5): order history, day totals and the
shop's cash ledger, from the read-only orders and cash records.

Dates are Manila days, both ends included. Sales and items sold count
delivered orders only; cash received is what riders paid the shop at
pickup; refunds and return fees are what the shop paid back.
"""

from __future__ import annotations

import csv
import io
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Count, Q, QuerySet, Sum
from django.db.models.functions import Coalesce, TruncDate

from cash.models import CashRecord
from catalog.hours import local_now
from catalog.models import Shop

from .models import Order, OrderItem

MANILA = ZoneInfo(settings.TIME_ZONE)
PAGE_SIZE = 50
DEFAULT_DAYS = 7
MAX_DAYS = 93
ZERO = Decimal("0.00")


class RecordsError(Exception):
    pass


@dataclass(frozen=True)
class Filters:
    start: date
    end: date
    status: str = ""

    @classmethod
    def parse(cls, start: date | None, end: date | None, status: str) -> Filters:
        today = local_now().date()
        end = end or today
        start = start or end - timedelta(days=DEFAULT_DAYS - 1)
        if start > end:
            raise RecordsError("The start date must be on or before the end date.")
        if (end - start).days + 1 > MAX_DAYS:
            raise RecordsError(f"Pick at most {MAX_DAYS} days.")
        if status and status not in Order.Status.values:
            raise RecordsError("Unknown status.")
        return cls(start=start, end=end, status=status)

    @property
    def since(self) -> datetime:
        return datetime.combine(self.start, time.min, tzinfo=MANILA)

    @property
    def until(self) -> datetime:
        return datetime.combine(self.end + timedelta(days=1), time.min, tzinfo=MANILA)


def shop_orders(shop: Shop, filters: Filters) -> QuerySet[Order]:
    orders = Order.objects.filter(
        shop=shop, created_at__gte=filters.since, created_at__lt=filters.until
    )
    if filters.status:
        orders = orders.filter(status=filters.status)
    return orders.annotate(item_count=Coalesce(Sum("items__quantity"), 0)).order_by(
        "-created_at", "-pk"
    )


def shop_cash(shop: Shop, filters: Filters) -> QuerySet[CashRecord]:
    return CashRecord.objects.filter(
        Q(from_party=CashRecord.Party.SHOP) | Q(to_party=CashRecord.Party.SHOP),
        order__shop=shop,
        created_at__gte=filters.since,
        created_at__lt=filters.until,
    ).order_by("-created_at", "-pk")


def _cash_sums(records: QuerySet[CashRecord]) -> dict[str, Decimal]:
    sums = records.aggregate(
        cash_received=Sum("amount", filter=Q(type=CashRecord.Type.SHOP_PAYOUT)),
        refunds=Sum("amount", filter=Q(type=CashRecord.Type.REFUND)),
        return_fees=Sum("amount", filter=Q(type=CashRecord.Type.RETURN_FEE)),
    )
    return {key: value or ZERO for key, value in sums.items()}


def totals(shop: Shop, filters: Filters) -> dict:
    orders = Order.objects.filter(
        shop=shop, created_at__gte=filters.since, created_at__lt=filters.until
    )
    if filters.status:
        orders = orders.filter(status=filters.status)
    delivered = orders.filter(status=Order.Status.DELIVERED)
    counted = orders.aggregate(
        orders=Count("pk"),
        delivered=Count("pk", filter=Q(status=Order.Status.DELIVERED)),
    )
    items_sold = OrderItem.objects.filter(order__in=delivered).aggregate(
        total=Sum("quantity")
    )["total"]
    sales = delivered.aggregate(total=Sum("items_total"))["total"]
    return {
        **counted,
        "items_sold": items_sold or 0,
        "sales": sales or ZERO,
        **_cash_sums(shop_cash(shop, filters)),
    }


def days(shop: Shop, filters: Filters) -> list[dict]:
    """One row per Manila day that had orders or cash, newest first."""
    orders = Order.objects.filter(
        shop=shop, created_at__gte=filters.since, created_at__lt=filters.until
    )
    if filters.status:
        orders = orders.filter(status=filters.status)
    by_day: dict[date, dict] = {}

    def row(day: date) -> dict:
        return by_day.setdefault(
            day,
            {
                "date": day,
                "orders": 0,
                "delivered": 0,
                "items_sold": 0,
                "sales": ZERO,
                "cash_received": ZERO,
            },
        )

    for entry in (
        orders.annotate(day=TruncDate("created_at", tzinfo=MANILA))
        .values("day")
        .annotate(
            orders=Count("pk"),
            delivered=Count("pk", filter=Q(status=Order.Status.DELIVERED)),
            sales=Sum("items_total", filter=Q(status=Order.Status.DELIVERED)),
        )
    ):
        target = row(entry["day"])
        target.update(
            orders=entry["orders"],
            delivered=entry["delivered"],
            sales=entry["sales"] or ZERO,
        )
    for entry in (
        OrderItem.objects.filter(order__in=orders.filter(status=Order.Status.DELIVERED))
        .annotate(day=TruncDate("order__created_at", tzinfo=MANILA))
        .values("day")
        .annotate(sold=Sum("quantity"))
    ):
        row(entry["day"])["items_sold"] = entry["sold"] or 0
    for entry in (
        shop_cash(shop, filters)
        .filter(type=CashRecord.Type.SHOP_PAYOUT)
        .annotate(day=TruncDate("created_at", tzinfo=MANILA))
        .values("day")
        .annotate(received=Sum("amount"))
    ):
        row(entry["day"])["cash_received"] = entry["received"] or ZERO
    return sorted(by_day.values(), key=lambda item: item["date"], reverse=True)


def page_of(orders: QuerySet[Order], page: int) -> tuple[list[Order], int, int]:
    count = orders.count()
    pages = max(1, -(-count // PAGE_SIZE))
    page = min(max(page, 1), pages)
    start = (page - 1) * PAGE_SIZE
    return list(orders[start : start + PAGE_SIZE]), count, pages


CSV_HEADER = [
    "Order",
    "Placed",
    "Status",
    "Customer",
    "Items",
    "Items total",
    "Discount",
    "Delivery fee",
    "Service fee",
    "Total",
]


def as_csv(orders: QuerySet[Order]) -> str:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(CSV_HEADER)
    for order in orders.iterator():
        writer.writerow(
            [
                order.pk,
                order.created_at.astimezone(MANILA).strftime("%Y-%m-%d %H:%M"),
                order.get_status_display(),
                _safe(order.customer_name),
                order.item_count,
                order.items_total,
                order.discount,
                order.delivery_fee,
                order.service_fee,
                order.total,
            ]
        )
    return out.getvalue()


def _safe(text: str) -> str:
    """Stop a spreadsheet from running a customer-typed formula (CSV
    injection)."""
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text
