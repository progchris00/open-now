"""What a rider earned (R3): delivery fees for delivered orders and the
return fees shops paid back, by Manila day, from the rider's own orders
only. Cash on hand comes from the rider record."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate

from cash.models import CashRecord
from catalog.hours import local_now
from orders.models import Order

from .models import Rider

MANILA = ZoneInfo(settings.TIME_ZONE)
ZERO = Decimal("0.00")
MAX_DAYS = 93


class EarningsError(Exception):
    pass


def _window(start: date, end: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(start, time.min, tzinfo=MANILA),
        datetime.combine(end + timedelta(days=1), time.min, tzinfo=MANILA),
    )


def _delivered(rider: Rider, start: date, end: date):
    since, until = _window(start, end)
    return Order.objects.filter(
        rider=rider,
        status=Order.Status.DELIVERED,
        created_at__gte=since,
        created_at__lt=until,
    )


def period(rider: Rider, start: date, end: date) -> dict:
    orders = _delivered(rider, start, end)
    sums = orders.aggregate(deliveries=Count("pk"), fees=Sum("delivery_fee"))
    since, until = _window(start, end)
    returns = CashRecord.objects.filter(
        order__rider=rider,
        type=CashRecord.Type.RETURN_FEE,
        to_party=CashRecord.Party.RIDER,
        created_at__gte=since,
        created_at__lt=until,
    ).aggregate(total=Sum("amount"))["total"]
    return {
        "deliveries": sums["deliveries"] or 0,
        "fees": sums["fees"] or ZERO,
        "return_fees": returns or ZERO,
    }


def week_days(rider: Rider, monday: date) -> list[dict]:
    """UI84-5: fees and deliveries for each Manila day, Monday to Sunday."""
    sunday = monday + timedelta(days=6)
    rows = (
        _delivered(rider, monday, sunday)
        .annotate(day=TruncDate("created_at", tzinfo=MANILA))
        .values("day")
        .annotate(deliveries=Count("pk"), fees=Sum("delivery_fee"))
    )
    by_day = {row["day"]: row for row in rows}
    days = []
    for offset in range(7):
        day = monday + timedelta(days=offset)
        row = by_day.get(day, {})
        days.append(
            {
                "date": day,
                "deliveries": row.get("deliveries") or 0,
                "fees": row.get("fees") or ZERO,
            }
        )
    return days


def range_of(start: date | None, end: date | None) -> tuple[date, date]:
    today = local_now().date()
    end = end or today
    start = start or end.replace(day=1)
    if start > end:
        raise EarningsError("The start date must be on or before the end date.")
    if (end - start).days + 1 > MAX_DAYS:
        raise EarningsError(f"Pick at most {MAX_DAYS} days.")
    return start, end


def earnings(rider: Rider, start: date | None = None, end: date | None = None) -> dict:
    start, end = range_of(start, end)
    today = local_now().date()
    week_start = today - timedelta(days=today.weekday())
    orders = (
        _delivered(rider, start, end)
        .select_related("shop")
        .order_by("-created_at", "-pk")[:200]
    )
    return {
        "today": period(rider, today, today),
        "week": period(rider, week_start, today),
        "month": period(rider, today.replace(day=1), today),
        "cash_on_hand": rider.cash_on_hand,
        "days": week_days(rider, week_start),
        "orders": [
            {
                "id": order.pk,
                "delivered_at": order.created_at,
                "shop_name": order.shop.name,
                "fee": order.delivery_fee,
            }
            for order in orders
        ],
    }
