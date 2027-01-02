"""Running the pilot (S3-18.1, S3-20.1, S4-07.1).

dashboard     today's tiles and the inbox of everything waiting on an
              admin, oldest first
find_orders   look up orders by number, shop name or customer number
shops_today   every shop of an area with today's check-in and open state
pause_area    the one-tap area pause (a typhoon), audited
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from django.db.models import Q
from django.utils import timezone

from audit.log import record
from billing.models import MonthlyBill
from catalog.hours import checkin_on, is_open, local_now
from catalog.models import Area, Shop
from orders.models import OPEN_STATUSES, Order
from riders.models import Rider


@dataclass(frozen=True)
class InboxItem:
    kind: str
    id: int
    title: str
    detail: str
    since: datetime


def _start_of_today() -> datetime:
    return local_now().replace(hour=0, minute=0, second=0, microsecond=0)


def tiles() -> dict:
    today = Order.objects.filter(created_at__gte=_start_of_today())
    return {
        "orders_today": today.count(),
        "delivered_today": today.filter(status=Order.Status.DELIVERED).count(),
        "open_orders": Order.objects.filter(status__in=OPEN_STATUSES).count(),
        "riders_online": Rider.objects.filter(online=True).count(),
        "paused_areas": Area.objects.filter(paused=True, active=True).count(),
    }


def dashboard_items() -> list[InboxItem]:
    items: list[InboxItem] = []
    for shop in Shop.objects.filter(status=Shop.Status.PENDING):
        items.append(
            InboxItem(
                "shop_approval",
                shop.pk,
                shop.name,
                "Shop waiting for approval",
                shop.created_at,
            )
        )
    for rider in Rider.objects.filter(status=Rider.Status.PENDING).select_related(
        "user__account"
    ):
        items.append(
            InboxItem(
                "rider_approval",
                rider.pk,
                rider.user.account.mobile,
                "Rider waiting for approval",
                rider.created_at,
            )
        )
    for order in Order.objects.filter(
        needs_dispatch=True, rider__isnull=True, status=Order.Status.READY
    ).select_related("shop"):
        items.append(
            InboxItem(
                "needs_rider",
                order.pk,
                f"Order #{order.pk}",
                f"No rider accepted ({order.shop.name})",
                order.created_at,
            )
        )
    for order in (
        Order.objects.exclude(cash_issue="")
        .filter(status__in=OPEN_STATUSES)
        .select_related("shop")
    ):
        items.append(
            InboxItem(
                "cash_problem",
                order.pk,
                f"Order #{order.pk}",
                order.cash_issue,
                order.created_at,
            )
        )
    for bill in MonthlyBill.objects.filter(
        status=MonthlyBill.Status.OPEN, due_date__lt=local_now().date()
    ).select_related("shop"):
        items.append(
            InboxItem(
                "unpaid_bill",
                bill.pk,
                bill.shop.name,
                f"Bill of {bill.month:%B %Y} unpaid",
                bill.created_at,
            )
        )
    return sorted(items, key=lambda item: item.since)


def find_orders(query: str):
    orders = Order.objects.select_related("shop").order_by("-created_at")
    query = query.strip()
    if not query:
        return orders[:50]
    match = Q(shop__name__icontains=query) | Q(customer_mobile__icontains=query)
    if query.isdigit():
        match |= Q(pk=int(query))
    return orders.filter(match)[:50]


def _clock(t) -> str:
    """09:00 → '9:00 AM'."""
    hour = t.hour % 12 or 12
    return f"{hour}:{t.minute:02d} {'AM' if t.hour < 12 else 'PM'}"


def hours_today_text(shop: Shop) -> str:
    """UI15-4: today's hours in words, after the check-in answer."""
    from catalog.hours import effective_hours, second_range

    opens, closes, closed = effective_hours(shop)
    if closed or opens is None or closes is None:
        return "Closed today"
    text = f"{_clock(opens)} – {_clock(closes)}"
    later = second_range(shop)
    if later:
        text += f", {_clock(later[0])} – {_clock(later[1])}"
    return text


def shops_today(area: Area) -> list[dict]:
    from datetime import timedelta

    from catalog.models import DailyCheckIn

    today = local_now().date()
    # UI48-2: four weeks for the calendar; the last seven stay for older clients.
    days = [today - timedelta(days=n) for n in range(27, -1, -1)]
    shops = list(
        Shop.objects.filter(area=area)
        .exclude(status=Shop.Status.DISABLED)
        .select_related("owner__account", "category", "place__city__province")
        .prefetch_related("hours")
    )
    # UI15-4: the last 7 days of answers, in one query.
    answers: dict[tuple[int, object], str] = {
        (c.shop_id, c.date): c.answer
        for c in DailyCheckIn.objects.filter(shop__in=shops, date__gte=days[0])
    }
    # UI15-5: today's pokes per shop, in one query.
    from catalog.models import ShopPoke

    start = local_now().replace(hour=0, minute=0, second=0, microsecond=0)
    pokes: dict[int, list] = {}
    for p in ShopPoke.objects.filter(shop__in=shops, created_at__gte=start).order_by(
        "created_at"
    ):
        pokes.setdefault(p.shop_id, []).append(p.created_at)
    rows = []
    for shop in shops:
        checkin = checkin_on(shop, today)
        place = shop.place
        rows.append(
            {
                "id": shop.pk,
                "name": shop.name,
                "status": shop.status,
                "answer": checkin.answer if checkin else None,
                "reason": checkin.private_reason if checkin else "",
                "message": checkin.customer_message if checkin else "",
                "is_open": is_open(shop),
                # UI5-1: Map and Call on the admin's Today's shops.
                "lat": shop.location.y,
                "lng": shop.location.x,
                "phone": getattr(getattr(shop.owner, "account", None), "mobile", "")
                or "",
                # UI15-4: hours, check-in time, place and the last 7 days.
                "hours_today": hours_today_text(shop),
                "checked_in_at": checkin.answered_at if checkin else None,
                "area_id": area.pk,
                "area_name": area.name,
                "category": shop.category.name,
                "barangay": place.name if place else shop.barangay,
                "barangay_code": place.pk if place else "",
                "city": place.city.name if place else "",
                "city_code": place.city_id if place else "",
                "province": place.city.province.name if place else "",
                "province_code": place.city.province_id if place else "",
                "last_7": [
                    {"date": d, "answer": answers.get((shop.pk, d))} for d in days[-7:]
                ],
                "last_28": [
                    {"date": d, "answer": answers.get((shop.pk, d))} for d in days
                ],
                "joined_on": timezone.localtime(shop.created_at).date(),
                "last_poke_at": (pokes.get(shop.pk) or [None])[-1],
                "pokes_today": len(pokes.get(shop.pk, [])),
            }
        )
    return rows


def pause_area(area: Area, paused: bool, reason: str, *, by) -> Area:
    before = {"paused": area.paused, "reason": area.pause_reason}
    area.paused = paused
    area.pause_reason = reason if paused else ""
    area.save(update_fields=["paused", "pause_reason"])
    record(
        who=by,
        what="area.paused" if paused else "area.resumed",
        target=area,
        before=before,
        after={
            "paused": paused,
            "reason": area.pause_reason,
            "at": str(timezone.now()),
        },
    )
    return area


def cash_cases():
    """Orders with a cash problem the shop reported, oldest first (S4-08.1)."""
    return (
        Order.objects.exclude(cash_issue="")
        .select_related("shop")
        .prefetch_related("cash_records")
        .order_by("created_at")
    )


def decide_cash_case(order: Order, note: str, correction: dict | None, *, by) -> Order:
    """Close a cash problem with a note, and a correcting record if needed."""
    from django.db import transaction

    from cash.services import correct_cash

    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if correction:
            correct_cash(
                order=order,
                amount=correction["amount"],
                from_party=correction["from_party"],
                to_party=correction["to_party"],
                reason=note,
                created_by=by,
            )
        before = order.cash_issue
        order.cash_issue = ""
        order.save(update_fields=["cash_issue"])
        record(
            who=by,
            what="order.cash_case_decided",
            target=order,
            before={"cash_issue": before},
            after={"note": note, "correction": bool(correction)},
        )
    return order
