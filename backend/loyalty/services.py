"""T3: earn, hold, spend, release, reverse and expire Balik Suki points."""

from __future__ import annotations

from datetime import timedelta
from decimal import ROUND_FLOOR, Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from settings_store.cache import get_setting

from .models import PointsEntry, Program, Reward

Kind = PointsEntry.Kind


class SukiError(Exception):
    pass


def _sum(rows) -> int:
    return int(rows.aggregate(total=Sum("points"))["total"] or 0)


def balance(shop, customer, now=None) -> dict:
    now = now or timezone.now()
    rows = PointsEntry.objects.filter(shop=shop, customer=customer)
    return {
        "available": _sum(rows.filter(available_at__lte=now)),
        "pending": _sum(rows.filter(available_at__gt=now)),
    }


def redeemable(program: Program | None, now=None) -> bool:
    if program is None:
        return False
    if program.active:
        return True
    if program.left_at is None:
        return False
    days = int(get_setting("suki_wind_down_days"))
    return (now or timezone.now()) - program.left_at <= timedelta(days=days)


def _multiplier(program: Program, customer) -> Decimal:
    from accounts.models import Account

    tier = Account.objects.filter(user=customer).values_list("tier", flat=True).first()
    return {
        "silver": program.silver_multiplier,
        "gold": program.gold_multiplier,
        "diamond": program.diamond_multiplier,
    }.get(tier or "basic", Decimal("1"))


def earn(order) -> int:
    """On delivery. Owners and staff earn nothing at their own shop."""
    program = Program.objects.filter(shop=order.shop, active=True).first()
    if program is None or order.customer_id is None:
        return 0
    if order.shop.members.filter(user_id=order.customer_id).exists():
        return 0
    paid = Decimal(order.items_total) - Decimal(order.discount)
    points = int(
        (paid / program.peso_per_point * _multiplier(program, order.customer)).quantize(
            Decimal("1"), ROUND_FLOOR
        )
    )
    if points <= 0:
        return 0
    hours = int(get_setting("suki_pending_hours"))
    PointsEntry.objects.create(
        shop=order.shop,
        customer=order.customer,
        order=order,
        kind=Kind.EARN,
        points=points,
        available_at=timezone.now() + timedelta(hours=hours),
    )
    return points


def _held(order) -> int:
    rows = PointsEntry.objects.filter(order=order)
    return -_sum(rows.filter(kind=Kind.HOLD)) - _sum(rows.filter(kind=Kind.RELEASE))


def hold_for(order, reward: Reward, customer) -> None:
    """At placement. Locks the program row so the same points can't be
    spent twice by two orders at once."""
    from orders.services import PlacementError

    now = timezone.now()
    program = Program.objects.select_for_update().filter(shop=reward.shop).first()
    if not redeemable(program, now):
        raise PlacementError("This shop isn't running Balik Suki.", field="reward")
    if (
        not reward.active
        or reward.product.archived
        or not reward.product.available
        or (reward.starts_on and timezone.localdate(now) < reward.starts_on)
        or (reward.ends_on and timezone.localdate(now) > reward.ends_on)
    ):
        raise PlacementError("This reward isn't available now.", field="reward")
    if reward.stock is not None:
        used = order.__class__.objects.filter(reward=reward).exclude(pk=order.pk)
        if used.exclude(status__in=["cancelled", "rejected", "failed"]).count() >= (
            reward.stock
        ):
            raise PlacementError("This reward is sold out.", field="reward")
    if reward.per_month is not None:
        month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        this_month = (
            order.__class__.objects.filter(
                reward=reward, customer=customer, created_at__gte=month
            )
            .exclude(pk=order.pk)
            .exclude(status__in=["cancelled", "rejected", "failed"])
        )
        if this_month.count() >= reward.per_month:
            raise PlacementError(
                "You already used this reward this month.", field="reward"
            )
    if balance(reward.shop, customer, now)["available"] < reward.points:
        raise PlacementError("You don't have enough points.", field="reward")
    PointsEntry.objects.create(
        shop=reward.shop,
        customer=customer,
        order=order,
        kind=Kind.HOLD,
        points=-reward.points,
        available_at=now,
    )


def on_status(order, status: str) -> None:
    """Called inside the status change: spend or release held points, earn."""
    held = _held(order)
    now = timezone.now()
    if status == "delivered":
        if held:
            PointsEntry.objects.create(
                shop=order.shop,
                customer=order.customer,
                order=order,
                kind=Kind.RELEASE,
                points=held,
                available_at=now,
            )
            PointsEntry.objects.create(
                shop=order.shop,
                customer=order.customer,
                order=order,
                kind=Kind.REDEEM,
                points=-held,
                available_at=now,
            )
        earn(order)
    elif status in ("cancelled", "rejected", "failed") and held:
        PointsEntry.objects.create(
            shop=order.shop,
            customer=order.customer,
            order=order,
            kind=Kind.RELEASE,
            points=held,
            available_at=now,
        )


def reverse(order) -> int:
    """A complaint resolved with a refund takes the earned points back."""
    rows = PointsEntry.objects.filter(order=order)
    earned = _sum(rows.filter(kind=Kind.EARN)) + _sum(rows.filter(kind=Kind.REVERSE))
    if earned <= 0:
        return 0
    earn_row = rows.filter(kind=Kind.EARN).first()
    PointsEntry.objects.create(
        shop=order.shop,
        customer=order.customer,
        order=order,
        kind=Kind.REVERSE,
        points=-earned,
        available_at=earn_row.available_at,
    )
    return earned


@transaction.atomic
def expire_points(now=None) -> int:
    """Nightly: earned points older than suki_points_expire_days go, oldest
    first (what was already spent or expired comes off those first)."""
    now = now or timezone.now()
    cutoff = now - timedelta(days=int(get_setting("suki_points_expire_days")))
    total = 0
    pairs = (
        PointsEntry.objects.filter(kind=Kind.EARN, available_at__lt=cutoff)
        .values_list("shop_id", "customer_id")
        .distinct()
    )
    for shop_id, customer_id in pairs:
        rows = PointsEntry.objects.filter(shop_id=shop_id, customer_id=customer_id)
        old = _sum(rows.filter(kind__in=[Kind.EARN], available_at__lt=cutoff))
        used = -_sum(rows.filter(kind__in=[Kind.REDEEM, Kind.REVERSE, Kind.EXPIRE]))
        available = _sum(rows.filter(available_at__lte=now))
        amount = min(max(0, old - used), max(0, available))
        if amount:
            PointsEntry.objects.create(
                shop_id=shop_id,
                customer_id=customer_id,
                kind=Kind.EXPIRE,
                points=-amount,
                available_at=min(now, timezone.now()),
            )
            total += amount
    return total


def shop_stats(shop) -> dict:
    rows = PointsEntry.objects.filter(shop=shop)
    return {
        "members": rows.values("customer").distinct().count(),
        "given": _sum(rows.filter(kind=Kind.EARN)),
        "redeemed": -_sum(rows.filter(kind=Kind.REDEEM)),
    }


def customers_points(customer, now=None) -> list[dict]:
    now = now or timezone.now()
    rows = PointsEntry.objects.filter(customer=customer)
    out = []
    for shop_id in rows.values_list("shop_id", flat=True).distinct():
        from catalog.models import Shop

        shop = Shop.objects.get(pk=shop_id)
        out.append(
            {"shop_id": shop_id, "shop_name": shop.name, **balance(shop, customer, now)}
        )
    return out
