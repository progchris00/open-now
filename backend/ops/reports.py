"""The pilot's four measures (S4-09.1; plan section 3) for a period.

    acceptance    minutes New -> Accepted; share accepted within accept_minutes
    preparation   minutes Accepted -> Ready
    delivery      minutes Ready -> Delivered; failed deliveries
    cash          delivered orders with both a pickup payment and a
                  collection; open cash problems

Orders are those placed in the period (Manila days, end day included).
"""

from __future__ import annotations

from collections import Counter
from datetime import date, datetime, time, timedelta
from statistics import mean
from zoneinfo import ZoneInfo

from django.conf import settings

from cash.models import CashRecord
from orders.models import Order
from settings_store.cache import get_setting


def _minutes(rows: dict[str, datetime], start: str, end: str) -> float | None:
    if start in rows and end in rows:
        return (rows[end] - rows[start]).total_seconds() / 60
    return None


def _average(values: list[float]) -> float | None:
    return round(mean(values), 1) if values else None


def pilot_report(start: date, end: date, area_id: int | None = None) -> dict:
    zone = ZoneInfo(settings.TIME_ZONE)
    orders = Order.objects.filter(
        created_at__gte=datetime.combine(start, time.min, tzinfo=zone),
        created_at__lt=datetime.combine(end + timedelta(days=1), time.min, tzinfo=zone),
    ).prefetch_related("status_history", "cash_records")
    if area_id:
        orders = orders.filter(shop__area_id=area_id)

    accept_limit = int(get_setting("accept_minutes"))
    accepted, prepared, delivered_minutes = [], [], []
    matching = 0
    statuses: Counter[str] = Counter()
    for order in orders[:5000]:
        statuses[order.status] += 1
        rows = {row.status: row.changed_at for row in order.status_history.all()}
        if (minutes := _minutes(rows, "new", "accepted")) is not None:
            accepted.append(minutes)
        if (minutes := _minutes(rows, "accepted", "ready")) is not None:
            prepared.append(minutes)
        if (minutes := _minutes(rows, "ready", "delivered")) is not None:
            delivered_minutes.append(minutes)
        if order.status == Order.Status.DELIVERED:
            kinds = {record.type for record in order.cash_records.all()}
            if {
                CashRecord.Type.SHOP_PAYOUT,
                CashRecord.Type.CUSTOMER_PAYMENT,
            } <= kinds:
                matching += 1

    from orders.models import OrderStatusHistory

    undo_rows = Counter(
        OrderStatusHistory.objects.filter(undo=True, order__in=orders).values_list(
            "order__shop_id", "order__shop__name"
        )
    )
    return {
        "undos": [
            {"shop_id": shop_id, "shop": name, "count": count}
            for (shop_id, name), count in sorted(undo_rows.items(), key=lambda r: -r[1])
        ],
        "start": start,
        "end": end,
        "orders": sum(statuses.values()),
        "by_status": dict(statuses),
        "acceptance": {
            "average_minutes": _average(accepted),
            "share_in_time": (
                round(sum(m <= accept_limit for m in accepted) / len(accepted), 2)
                if accepted
                else None
            ),
        },
        "preparation": {"average_minutes": _average(prepared)},
        "delivery": {
            "average_minutes": _average(delivered_minutes),
            "failed": statuses[Order.Status.FAILED],
        },
        "cash": {
            "delivered_with_matching_cash": matching,
            "open_cash_problems": orders.exclude(cash_issue="").count(),
        },
    }
