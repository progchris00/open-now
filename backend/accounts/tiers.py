"""T1: customer tiers (a trust level) and strikes.

The tier is earned by delivered orders and lost by strikes, so it rewards
good customers and protects shops (T2 uses it for the COD limit).
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta

from django.utils import timezone

from settings_store.cache import get_setting

TIERS = ["basic", "silver", "gold", "diamond"]
LABELS = {"basic": "Basic", "silver": "Silver", "gold": "Gold", "diamond": "Diamond"}
DIAMOND_ACCOUNT_DAYS = 90
DIAMOND_CLEAN_DAYS = 180
PER_DAY = 2
PER_SHOP = 5


def _setting(key: str) -> int:
    return int(get_setting(key))


def counted_orders(user, now: datetime | None = None) -> int:
    """Delivered orders in the window that count (anti-farming rules)."""
    from orders.models import Order

    now = now or timezone.now()
    since = now - timedelta(days=_setting("tier_window_days"))
    rows = (
        Order.objects.filter(
            customer=user,
            status=Order.Status.DELIVERED,
            created_at__gte=since,
            items_total__gte=get_setting("tier_min_order_value"),
        )
        .exclude(shop__members__user=user)
        .order_by("created_at")
        .values_list("shop_id", "created_at")
    )
    per_day: Counter = Counter()
    per_shop: Counter = Counter()
    count = 0
    for shop_id, created in rows:
        day = timezone.localdate(created)
        if per_day[day] >= PER_DAY or per_shop[shop_id] >= PER_SHOP:
            continue
        per_day[day] += 1
        per_shop[shop_id] += 1
        count += 1
    return count


def active_strikes(user, now: datetime | None = None):
    from .models import Strike

    return Strike.objects.filter(user=user, expires_at__gt=now or timezone.now())


def _tier_by_count(user, count: int, now: datetime) -> str:
    from .models import Strike

    if count >= _setting("tier_diamond_orders"):
        account = getattr(user, "account", None)
        old_enough = account is not None and (
            now - account.created_at >= timedelta(days=DIAMOND_ACCOUNT_DAYS)
        )
        clean = not Strike.objects.filter(
            user=user, created_at__gte=now - timedelta(days=DIAMOND_CLEAN_DAYS)
        ).exists()
        if old_enough and clean:
            return "diamond"
        return "gold"
    if count >= _setting("tier_gold_orders"):
        return "gold"
    if count >= _setting("tier_silver_orders"):
        return "silver"
    return "basic"


def tier_of(user, now: datetime | None = None) -> str:
    now = now or timezone.now()
    tier = _tier_by_count(user, counted_orders(user, now), now)
    if active_strikes(user, now).exists():
        tier = TIERS[max(0, TIERS.index(tier) - 1)]
    return tier


def next_step(user, now: datetime | None = None) -> tuple[str | None, int]:
    """The next tier and how many more counted orders reach it."""
    count = counted_orders(user, now)
    for tier, key in (
        ("silver", "tier_silver_orders"),
        ("gold", "tier_gold_orders"),
        ("diamond", "tier_diamond_orders"),
    ):
        if count < _setting(key):
            return tier, _setting(key) - count
    return None, 0


def refresh_tier(user) -> str:
    account = getattr(user, "account", None)
    tier = tier_of(user)
    if account is not None and account.tier != tier:
        account.tier = tier
        account.save(update_fields=["tier"])
    return tier


def cod_off_until(user, now: datetime | None = None) -> datetime | None:
    """2 active strikes: cash on delivery is off for strike_cod_off_days from
    the second one. Online payment stays allowed."""
    now = now or timezone.now()
    strikes = list(active_strikes(user, now))
    if len(strikes) < 2:
        return None
    until = strikes[-1].created_at + timedelta(days=_setting("strike_cod_off_days"))
    return until if until > now else None


def add_strike(user, reason: str, order=None):
    """Record a strike; the third active one blocks the number for review."""
    from audit.log import record
    from support.services import block, is_blocked

    from .models import Strike

    strike = Strike.objects.create(
        user=user,
        reason=reason,
        order=order,
        expires_at=timezone.now() + timedelta(days=_setting("strike_days")),
    )
    record(who=None, what="customer.strike", target=strike, after={"reason": reason})
    account = getattr(user, "account", None)
    if (
        account is not None
        and active_strikes(user).count() >= 3
        and not is_blocked(account.mobile)
    ):
        block(account.mobile, "Three strikes; held for admin review.", by=None)
    refresh_tier(user)
    return strike
