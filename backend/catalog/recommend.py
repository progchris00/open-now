"""C6: "Recommended for you", simple and explainable (no machine learning).

Points for a shop: a category the customer chose, open now, open at the
times they usually order, prices that fit their budget, and their past
orders. After 3 delivered orders the history counts more than the survey.
Every shop stays in the list; this only picks up to 8 to show first.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import time

from orders.models import Order

from .models import CustomerPreference

TOP = 8
HISTORY_AFTER = 3

WINDOWS = {
    "breakfast": (time(6), time(10)),
    "lunch": (time(11), time(14)),
    "merienda": (time(15), time(17)),
    "dinner": (time(18), time(21)),
    "late_night": (time(22), time(2)),
}

BUDGETS = {"under_200": (0, 200), "200_500": (200, 500), "over_500": (500, 10**6)}


def _overlaps(a: tuple[time, time], b: tuple[time, time]) -> bool:
    def minutes(span):
        start = span[0].hour * 60 + span[0].minute
        end = span[1].hour * 60 + span[1].minute
        if end <= start:
            end += 24 * 60
        return start, end

    (s1, e1), (s2, e2) = minutes(a), minutes(b)
    return any(s1 + shift < e2 and s2 < e1 + shift for shift in (-1440, 0, 1440))


def _history(user) -> tuple[int, set[int], set[int]]:
    rows = Order.objects.filter(customer=user, status=Order.Status.DELIVERED)
    shops = set(rows.values_list("shop_id", flat=True))
    categories = set(rows.values_list("shop__category_id", flat=True))
    return rows.count(), shops, categories


def score(user, row, *, prefs=None, history=None) -> tuple[float, str]:
    """(points, reason) for one listed shop."""
    if prefs is None:
        prefs = CustomerPreference.objects.filter(user=user).first()
    count, shops, categories = history if history is not None else _history(user)
    shop = row.shop
    survey = 0.5 if count >= HISTORY_AFTER else 1.0
    parts: list[tuple[float, str]] = []
    if shop.pk in shops:
        parts.append(
            (4.0 if count >= HISTORY_AFTER else 2.0, "You ordered here before")
        )
    elif shop.category_id in categories:
        parts.append((2.0, f"You like {shop.category.name}"))
    if prefs and shop.category.slug in (prefs.categories or []):
        parts.append((3.0 * survey, f"Because you chose {shop.category.name}"))
    if prefs and prefs.times:
        hours = [(h.opens, h.closes) for h in shop.hours.all() if h.opens and h.closes]
        if any(
            _overlaps(WINDOWS[t], span)
            for t in prefs.times
            if t in WINDOWS
            for span in hours
        ):
            parts.append((1.0 * survey, "Open when you usually order"))
    if prefs and prefs.budget in BUDGETS:
        prices = [p.price for p in shop.products.all() if not p.archived]
        if prices:
            low, high = BUDGETS[prefs.budget]
            average = float(sum(prices) / len(prices))
            if low <= average * 2 <= high or (
                prefs.budget == "over_500" and average > 250
            ):
                parts.append((1.0 * survey, "Fits your budget"))
    if not parts:
        return 0.0, ""
    if row.is_open:
        parts.append((1.0, "Open now"))
    points = sum(value for value, _ in parts)
    reason = max(parts, key=lambda part: part[0])[1]
    return points, reason


def mark_recommended(user, rows: list) -> list:
    """Up to TOP rows marked recommended, with a reason. Same rows, same order."""
    if not getattr(user, "is_authenticated", False):
        return rows
    prefs = CustomerPreference.objects.filter(user=user).first()
    history = _history(user)
    scored = [
        (score(user, row, prefs=prefs, history=history), index)
        for index, row in enumerate(rows)
    ]
    best = sorted(
        ((points, reason, index) for (points, reason), index in scored if points > 0),
        key=lambda item: (-item[0], item[2]),
    )[:TOP]
    rows = list(rows)
    for _points, reason, index in best:
        rows[index] = replace(rows[index], recommended=True, reason=reason)
    return rows
