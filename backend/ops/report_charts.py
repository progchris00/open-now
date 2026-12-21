"""UI23-4: the data behind the Reports charts, one section at a time.

Every series covers the chosen Manila days (end included), with empty days
filled with zeros. Ranges longer than 92 days are grouped by week (Monday),
so a year never draws 366 thin bars. Nothing here changes data.

Sections: overview, orders, sales, speed, delivery, customers, money, trust,
shops. Each returns {"bucket": "day" | "week", ...series}.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from statistics import mean
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import Count, Min, Q, Sum

from orders.models import Order

SECTIONS = (
    "overview",
    "orders",
    "sales",
    "speed",
    "delivery",
    "customers",
    "money",
    "trust",
    "shops",
)
ZERO = Decimal("0.00")
STOPPED = {"cancelled", "rejected", "failed", "not_collected"}
DONE = "delivered"
WEEK_AFTER_DAYS = 92
TOP = 10


def zone() -> ZoneInfo:
    return ZoneInfo(settings.TIME_ZONE)


def bounds(start: date, end: date) -> tuple[datetime, datetime]:
    return (
        datetime.combine(start, time.min, tzinfo=zone()),
        datetime.combine(end + timedelta(days=1), time.min, tzinfo=zone()),
    )


def bucket_of(start: date, end: date) -> str:
    return "week" if (end - start).days + 1 > WEEK_AFTER_DAYS else "day"


def key_of(moment: datetime, bucket: str) -> date:
    day = moment.astimezone(zone()).date()
    return day - timedelta(days=day.weekday()) if bucket == "week" else day


def keys(start: date, end: date, bucket: str) -> list[date]:
    first = start - timedelta(days=start.weekday()) if bucket == "week" else start
    step = timedelta(days=7 if bucket == "week" else 1)
    out, day = [], first
    while day <= end:
        out.append(day)
        day += step
    return out


def money(value) -> str:
    return str((value or ZERO).quantize(Decimal("0.01")))


def avg(values: list[float]) -> float | None:
    return round(mean(values), 1) if values else None


def top_with_others(counter: dict, value_key: str, extra: dict | None = None) -> list:
    rows = sorted(counter.items(), key=lambda kv: -kv[1])
    out = [
        {"name": name, value_key: value, **(extra or {}).get(name, {})}
        for name, value in rows[:TOP]
    ]
    rest = sum(value for _, value in rows[TOP:])
    if rest:
        out.append({"name": "Others", value_key: rest})
    return out


def orders_in(start: date, end: date, area: int | None):
    low, high = bounds(start, end)
    orders = Order.objects.filter(created_at__gte=low, created_at__lt=high)
    if area:
        orders = orders.filter(shop__area_id=area)
    return orders


def net(order) -> Decimal:
    return (order.items_total or ZERO) - (order.discount or ZERO)


def totals(start: date, end: date, area: int | None) -> dict:
    """The overview figures for one period (used twice for the comparison)."""
    orders = list(
        orders_in(start, end, area).values(
            "status", "items_total", "discount", "customer_id", "created_at"
        )
    )
    delivered = [o for o in orders if o["status"] == DONE]
    sales = sum(
        ((o["items_total"] or ZERO) - (o["discount"] or ZERO) for o in delivered), ZERO
    )
    low, high = bounds(start, end)
    first_orders = (
        Order.objects.values("customer")
        .annotate(first=Min("created_at"))
        .filter(first__gte=low, first__lt=high)
    )
    if area:
        first_orders = first_orders.filter(shop__area_id=area)
    minutes = delivery_minutes(start, end, area)
    return {
        "orders": len(orders),
        "sales": money(sales),
        "avg_order_value": money(sales / len(delivered)) if delivered else None,
        "delivery_minutes": avg(minutes),
        "cancelled_share": (
            round(sum(o["status"] in STOPPED for o in orders) / len(orders), 3)
            if orders
            else None
        ),
        "new_customers": first_orders.count(),
    }


def delivery_minutes(start: date, end: date, area: int | None) -> list[float]:
    """Ready → Delivered minutes of the period's delivered orders."""
    from orders.models import OrderStatusHistory

    rows = defaultdict(dict)
    history = OrderStatusHistory.objects.filter(
        order__in=orders_in(start, end, area).filter(status=DONE),
        status__in=["ready", "delivered"],
    ).values_list("order_id", "status", "changed_at")
    for order_id, status, at in history[:20000]:
        rows[order_id].setdefault(status, at)
    return [
        (r["delivered"] - r["ready"]).total_seconds() / 60
        for r in rows.values()
        if "ready" in r and "delivered" in r
    ]


def overview(start, end, area, compare):
    now = totals(start, end, area)
    out = {"totals": now, "previous": None}
    if compare:
        length = (end - start).days + 1
        prev_end = start - timedelta(days=1)
        out["previous"] = totals(prev_end - timedelta(days=length - 1), prev_end, area)
    out.update(section_orders(start, end, area))
    return out


def section_orders(start, end, area):
    bucket = bucket_of(start, end)
    per = {
        k: {"delivered": 0, "stopped": 0, "open": 0} for k in keys(start, end, bucket)
    }
    by_hour = [0] * 24
    heat = [[0] * 24 for _ in range(7)]
    outcomes: Counter[str] = Counter()
    for status, created in orders_in(start, end, area).values_list(
        "status", "created_at"
    ):
        row = per.setdefault(
            key_of(created, bucket), {"delivered": 0, "stopped": 0, "open": 0}
        )
        kind = (
            "delivered"
            if status == DONE
            else "stopped"
            if status in STOPPED
            else "open"
        )
        row[kind] += 1
        local = created.astimezone(zone())
        by_hour[local.hour] += 1
        heat[local.weekday()][local.hour] += 1
        outcomes[status] += 1
    return {
        "bucket": bucket,
        "per_period": [{"period": k, **v} for k, v in sorted(per.items())],
        "by_hour": by_hour,
        "heat": heat,
        "outcomes": dict(outcomes),
    }


def section_sales(start, end, area):
    bucket = bucket_of(start, end)
    per = {
        k: {"sales": ZERO, "orders": 0, "discounts": ZERO}
        for k in keys(start, end, bucket)
    }
    shops_sales: Counter = Counter()
    shops_orders: Counter = Counter()
    split = {"cash": ZERO, "online": ZERO}
    delivered = orders_in(start, end, area).filter(status=DONE).select_related("shop")
    for order in delivered.only(
        "created_at", "items_total", "discount", "payment_method", "shop__name"
    )[:50000]:
        value = net(order)
        row = per.setdefault(
            key_of(order.created_at, bucket),
            {"sales": ZERO, "orders": 0, "discounts": ZERO},
        )
        row["sales"] += value
        row["orders"] += 1
        row["discounts"] += order.discount or ZERO
        shops_sales[order.shop.name] += value
        shops_orders[order.shop.name] += 1
        split["online" if order.payment_method == "online" else "cash"] += value
    return {
        "bucket": bucket,
        "per_period": [
            {
                "period": k,
                "sales": money(v["sales"]),
                "avg_order_value": money(v["sales"] / v["orders"])
                if v["orders"]
                else None,
                "discounts": money(v["discounts"]),
            }
            for k, v in sorted(per.items())
        ],
        "top_shops": [
            {
                **row,
                "sales": money(row["sales"]),
                "orders": shops_orders.get(row["name"]),
            }
            for row in top_with_others(shops_sales, "sales")
        ],
        "payment_split": {k: money(v) for k, v in split.items()},
    }


def section_speed(start, end, area):
    from orders.models import OrderStatusHistory

    bucket = bucket_of(start, end)
    steps = defaultdict(dict)
    meta = {}
    orders = orders_in(start, end, area)
    for order_id, created, area_name in orders.values_list(
        "pk", "created_at", "shop__area__name"
    )[:50000]:
        meta[order_id] = (key_of(created, bucket), area_name)
    history = OrderStatusHistory.objects.filter(order__in=orders).values_list(
        "order_id", "status", "changed_at"
    )
    for order_id, status, at in history[:200000]:
        steps[order_id].setdefault(status, at)
    per = {k: defaultdict(list) for k in keys(start, end, bucket)}
    areas = defaultdict(list)

    def gap(row, a, b):
        return (row[b] - row[a]).total_seconds() / 60 if a in row and b in row else None

    for order_id, row in steps.items():
        if order_id not in meta:
            continue
        period, area_name = meta[order_id]
        bucket_rows = per.setdefault(period, defaultdict(list))
        for name, a, b in (
            ("accept", "new", "accepted"),
            ("prepare", "accepted", "ready"),
            ("deliver", "ready", "delivered"),
        ):
            if (minutes := gap(row, a, b)) is not None:
                bucket_rows[name].append(minutes)
                if name == "deliver":
                    areas[area_name].append(minutes)
    from settings_store.cache import get_setting

    limit = int(get_setting("accept_minutes"))
    return {
        "bucket": bucket,
        "accept_limit": limit,
        "per_period": [
            {
                "period": k,
                "accept": avg(v["accept"]),
                "prepare": avg(v["prepare"]),
                "deliver": avg(v["deliver"]),
                "in_time": (
                    round(sum(m <= limit for m in v["accept"]) / len(v["accept"]), 3)
                    if v["accept"]
                    else None
                ),
            }
            for k, v in sorted(per.items())
        ],
        "slowest_areas": sorted(
            (
                {"name": name or "No area", "minutes": avg(values)}
                for name, values in areas.items()
            ),
            key=lambda r: -(r["minutes"] or 0),
        )[:TOP],
    }


def section_delivery(start, end, area):
    from cash.models import CashRecord

    bucket = bucket_of(start, end)
    per = {
        k: {"failed": 0, "delivered": 0, "return_fees": ZERO}
        for k in keys(start, end, bucket)
    }
    riders: Counter = Counter()
    orders = orders_in(start, end, area)
    for status, created, rider in orders.values_list(
        "status", "created_at", "rider__name"
    )[:50000]:
        row = per.setdefault(
            key_of(created, bucket), {"failed": 0, "delivered": 0, "return_fees": ZERO}
        )
        if status == "failed":
            row["failed"] += 1
        if status == DONE:
            row["delivered"] += 1
            riders[rider or "Unnamed rider"] += 1
    fees = CashRecord.objects.filter(order__in=orders, type=CashRecord.Type.RETURN_FEE)
    for created, amount in fees.values_list("order__created_at", "amount"):
        per[key_of(created, bucket)]["return_fees"] += amount
    return {
        "bucket": bucket,
        "per_period": [
            {
                "period": k,
                "failed": v["failed"],
                "delivered": v["delivered"],
                "return_fees": money(v["return_fees"]),
            }
            for k, v in sorted(per.items())
        ],
        "top_riders": top_with_others(riders, "deliveries"),
    }


def section_customers(start, end, area):
    bucket = bucket_of(start, end)
    low, _ = bounds(start, end)
    orders = orders_in(start, end, area)
    earlier = set(
        Order.objects.filter(created_at__lt=low)
        .values_list("customer_id", flat=True)
        .distinct()
    )
    per = {k: {"new": set(), "returning": set()} for k in keys(start, end, bucket)}
    seen: set = set()
    total: Counter = Counter()
    for customer, created in orders.order_by("created_at").values_list(
        "customer_id", "created_at"
    )[:100000]:
        period = per.setdefault(
            key_of(created, bucket), {"new": set(), "returning": set()}
        )
        total[customer] += 1
        if customer in earlier or customer in seen:
            if customer not in period["new"]:
                period["returning"].add(customer)
        else:
            period["new"].add(customer)
        seen.add(customer)
    return {
        "bucket": bucket,
        "per_period": [
            {"period": k, "new": len(v["new"]), "returning": len(v["returning"])}
            for k, v in sorted(per.items())
        ],
        "repeat_rate": (
            round(sum(n > 1 for n in total.values()) / len(total), 3) if total else None
        ),
        "customers": len(total),
    }


def section_money(start, end, area):
    from billing.models import BillPayment, MonthlyBill
    from cash.models import CashRecord

    bucket = bucket_of(start, end)
    per = {
        k: {
            "openow_fees": ZERO,
            "delivery_fees": ZERO,
            "cash_collected": ZERO,
            "refunds": 0,
        }
        for k in keys(start, end, bucket)
    }
    orders = orders_in(start, end, area)
    for created, status, fee, payment_status in orders.values_list(
        "created_at", "status", "service_fee", "payment_status"
    )[:100000]:
        row = per.setdefault(
            key_of(created, bucket),
            {
                "openow_fees": ZERO,
                "delivery_fees": ZERO,
                "cash_collected": ZERO,
                "refunds": 0,
            },
        )
        if status == DONE:
            row["openow_fees"] += fee or ZERO
        if payment_status in ("refund_due", "refunded"):
            row["refunds"] += 1
    T = CashRecord.Type
    records = CashRecord.objects.filter(
        order__in=orders, type__in=[T.DELIVERY_PAYMENT, T.CUSTOMER_PAYMENT, T.CHANGE]
    )
    for created, kind, amount in records.values_list(
        "order__created_at", "type", "amount"
    ):
        row = per[key_of(created, bucket)]
        if kind == T.DELIVERY_PAYMENT:
            row["delivery_fees"] += amount
        elif kind == T.CUSTOMER_PAYMENT:
            row["cash_collected"] += amount
        else:
            row["cash_collected"] -= amount
    months = []
    first = end.replace(day=1)
    for back in range(5, -1, -1):
        y, m = first.year, first.month - back
        while m <= 0:
            y, m = y - 1, m + 12
        month = date(y, m, 1)
        bills = MonthlyBill.objects.filter(month=month)
        if area:
            bills = bills.filter(shop__area_id=area)
        billed = bills.aggregate(t=Sum("total"))["t"] or ZERO
        collected = (
            BillPayment.objects.filter(bill__in=bills).aggregate(t=Sum("amount"))["t"]
            or ZERO
        )
        months.append(
            {"month": month, "billed": money(billed), "collected": money(collected)}
        )
    return {
        "bucket": bucket,
        "per_period": [
            {
                "period": k,
                "openow_fees": money(v["openow_fees"]),
                "delivery_fees": money(v["delivery_fees"]),
                "cash_collected": money(v["cash_collected"]),
                "refunds": v["refunds"],
            }
            for k, v in sorted(per.items())
        ],
        "bills": months,
    }


def section_trust(start, end, area):
    from reviews.models import Review
    from support.models import Complaint

    bucket = bucket_of(start, end)
    low, high = bounds(start, end)
    complaints = Complaint.objects.filter(created_at__gte=low, created_at__lt=high)
    reviews = Review.objects.filter(
        created_at__gte=low, created_at__lt=high, hidden=False
    )
    if area:
        complaints = complaints.filter(order__shop__area_id=area)
        reviews = reviews.filter(order__shop__area_id=area)
    per = {k: Counter() for k in keys(start, end, bucket)}
    for created, kind in complaints.values_list("created_at", "type"):
        per.setdefault(key_of(created, bucket), Counter())[kind] += 1
    ratings = {k: {"shop": [], "rider": []} for k in keys(start, end, bucket)}
    stars: Counter = Counter()
    for created, shop, rider in reviews.values_list(
        "created_at", "shop_rating", "rider_rating"
    ):
        row = ratings.setdefault(key_of(created, bucket), {"shop": [], "rider": []})
        row["shop"].append(shop)
        stars[shop] += 1
        if rider:
            row["rider"].append(rider)
    return {
        "bucket": bucket,
        "complaints": [{"period": k, **dict(v)} for k, v in sorted(per.items())],
        "ratings": [
            {"period": k, "shop": avg(v["shop"]), "rider": avg(v["rider"])}
            for k, v in sorted(ratings.items())
        ],
        "stars": {str(n): stars.get(n, 0) for n in range(1, 6)},
    }


def section_shops(start, end, area):
    from catalog.models import Shop
    from orders.models import OrderStatusHistory

    bucket = bucket_of(start, end)
    low, high = bounds(start, end)
    orders = orders_in(start, end, area)
    by_area = (
        orders.values("shop__area__name")
        .annotate(
            orders=Count("pk"),
            delivered=Count("pk", filter=Q(status=DONE)),
        )
        .order_by("-orders")
    )
    sales: Counter = Counter()
    for name, items, discount in orders.filter(status=DONE).values_list(
        "shop__area__name", "items_total", "discount"
    )[:100000]:
        sales[name] += (items or ZERO) - (discount or ZERO)
    approved = {k: 0 for k in keys(start, end, bucket)}
    shops = Shop.objects.filter(approved_at__gte=low, approved_at__lt=high)
    if area:
        shops = shops.filter(area_id=area)
    for at in shops.values_list("approved_at", flat=True):
        approved[key_of(at, bucket)] = approved.get(key_of(at, bucket), 0) + 1
    undos = Counter(
        OrderStatusHistory.objects.filter(undo=True, order__in=orders).values_list(
            "order__shop__name", flat=True
        )
    )
    return {
        "bucket": bucket,
        "areas": [
            {
                "name": row["shop__area__name"] or "No area",
                "orders": row["orders"],
                "sales": money(sales.get(row["shop__area__name"])),
            }
            for row in by_area[:TOP]
        ],
        "approved": [{"period": k, "shops": v} for k, v in sorted(approved.items())],
        "undos": top_with_others(undos, "undos"),
    }


BUILDERS = {
    "orders": section_orders,
    "sales": section_sales,
    "speed": section_speed,
    "delivery": section_delivery,
    "customers": section_customers,
    "money": section_money,
    "trust": section_trust,
    "shops": section_shops,
}


def build(
    section: str, start: date, end: date, area: int | None, compare: bool
) -> dict:
    if section == "overview":
        return overview(start, end, area, compare)
    return BUILDERS[section](start, end, area)
