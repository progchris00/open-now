"""T2: large and fake order protection.

Cash on delivery is capped per tier (T1) and by the shop's own stricter
rules. Above the cap the customer pays online in full, or a down payment to
the shop's QR with the rest in cash. Shown before checkout, checked again at
placement.
"""

from __future__ import annotations

from decimal import ROUND_CEILING, Decimal

from settings_store.cache import get_setting

TIER_LABELS = {
    "basic": "Basic",
    "silver": "Silver",
    "gold": "Gold",
    "diamond": "Diamond",
}


def peso(amount: Decimal) -> str:
    amount = Decimal(amount)
    return f"₱{amount:,.0f}" if amount == amount.to_integral() else f"₱{amount:,.2f}"


def tier_of(customer) -> str:
    from accounts.models import Account

    tier = Account.objects.filter(user=customer).values_list("tier", flat=True).first()
    return tier or "basic"


def admin_max() -> Decimal:
    return Decimal(str(get_setting("cod_cap_diamond")))


def cod_limit(customer, shop) -> Decimal:
    """The most this customer may pay in cash at this shop."""
    limit = Decimal(str(get_setting(f"cod_cap_{tier_of(customer)}")))
    for own in (shop.max_cod_total, shop.online_required_above):
        if own is not None:
            limit = min(limit, Decimal(own))
    return limit


def downpayment(total: Decimal) -> Decimal:
    percent = Decimal(str(get_setting("downpayment_percent")))
    return (Decimal(total) * percent / 100).quantize(Decimal("1"), ROUND_CEILING)


def limit_message(customer, shop) -> str:
    tier = TIER_LABELS.get(tier_of(customer), "Basic")
    limit = peso(cod_limit(customer, shop))
    return f"As a {tier} customer you can pay up to {limit} in cash."


def check(customer, shop, total: Decimal, payment_method: str, wants_downpayment: bool):
    """Raise PlacementError when the order is above the cash limit and isn't
    paid online (in full or with a down payment)."""
    from .payments import online_available
    from .services import PlacementError

    limit = cod_limit(customer, shop)
    if payment_method == "cod":
        if total <= limit:
            return
        if not online_available(shop):
            raise PlacementError(
                f"Orders above {peso(limit)} need online payment, and this shop "
                "doesn't take it yet.",
                field="payment_method",
            )
        raise PlacementError(
            f"Orders above {peso(limit)} need online payment or a down payment of "
            f"{peso(downpayment(total))} first.",
            field="payment_method",
        )
    if wants_downpayment and total - downpayment(total) > limit:
        raise PlacementError(
            f"Even after the down payment, more than {peso(limit)} would be paid in "
            "cash. Pay the whole order online.",
            field="payment_method",
        )


def check_quantities(priced) -> None:
    from .services import PlacementError

    for line in priced:
        cap = line.product.max_per_order
        if cap and line.line.quantity > cap:
            raise PlacementError(
                f"You can order at most {cap} of {line.product.name}.", field="items"
            )
