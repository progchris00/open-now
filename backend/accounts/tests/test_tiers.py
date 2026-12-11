"""T1: customer tiers (a trust level) and strikes.

- Tier from delivered orders in the last tier_window_days: Basic 0-4,
  Silver tier_silver_orders+, Gold tier_gold_orders+, Diamond
  tier_diamond_orders+ (account 90+ days old, no strike in 180 days).
- Counted: delivered, items_total >= tier_min_order_value, at most 2 a day,
  at most 5 per shop, never from a shop where the person is staff.
- Strike (refused, unreachable on COD, not collected, fake order, false
  payment claim) lasts strike_days and drops the tier by one. 1 = warning,
  2 active = cash on delivery off for strike_cod_off_days (online still
  allowed), 3 = blocked for admin review.
- GET /api/me/tier; the shop sees customer_tier on the order.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user


@pytest.fixture
def customer(set_settings):
    set_settings(
        tier_window_days=180,
        tier_silver_orders=5,
        tier_gold_orders=15,
        tier_diamond_orders=40,
        tier_min_order_value=100,
        strike_days=90,
        strike_cod_off_days=30,
    )
    return make_user("customer")


def delivered(customer, shop=None, *, days_ago=0, items_total="100.00"):
    from ops.tests.test_ops import make_order
    from orders.models import Order

    order = make_order(shop or make_shop(), status="delivered")
    Order.objects.filter(pk=order.pk).update(
        customer=customer,
        items_total=Decimal(items_total),
        total=Decimal(items_total) + Decimal("45.00"),
        bill=Decimal(items_total) + Decimal("45.00"),
        change=Decimal("0"),
        created_at=timezone.now() - timedelta(days=days_ago),
    )
    return order


def test_thresholds(customer) -> None:
    from accounts.tiers import tier_of

    assert tier_of(customer) == "basic"
    for day in range(5):
        delivered(customer, days_ago=day)
    assert tier_of(customer) == "silver"


def test_counting_rules(customer) -> None:
    from accounts.tiers import counted_orders
    from shops.staff import add_staff

    shop = make_shop()
    for _ in range(3):
        delivered(customer, shop)  # same day: only 2 count
    delivered(customer, items_total="50.00")  # too small
    delivered(customer, days_ago=200)  # outside the window
    own = make_shop(name="Where I work")
    add_staff(
        own, mobile=customer.account.mobile, name="Me", role="staff", by=own.owner
    )
    delivered(customer, own, days_ago=3)
    assert counted_orders(customer) == 2


def test_at_most_five_per_shop(customer) -> None:
    from accounts.tiers import counted_orders

    shop = make_shop()
    for day in range(7):
        delivered(customer, shop, days_ago=day)
    assert counted_orders(customer) == 5


def test_strike_drops_a_tier_and_expires(customer) -> None:
    from accounts.models import Strike
    from accounts.tiers import add_strike, tier_of

    for day in range(5):
        delivered(customer, days_ago=day)
    add_strike(customer, "refused")
    assert tier_of(customer) == "basic"
    Strike.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
    assert tier_of(customer) == "silver"


def test_two_strikes_turn_cod_off_but_not_online(customer) -> None:
    from accounts.tiers import add_strike, cod_off_until

    add_strike(customer, "refused")
    assert cod_off_until(customer) is None
    add_strike(customer, "unreachable")
    assert cod_off_until(customer) is not None


def test_third_strike_blocks(customer) -> None:
    from accounts.tiers import add_strike
    from support.services import is_blocked

    for reason in ("refused", "unreachable", "not_collected"):
        add_strike(customer, reason)
    assert is_blocked(customer.account.mobile)


def test_refused_at_the_door_is_a_strike(customer) -> None:
    from accounts.models import Strike
    from ops.tests.test_ops import make_order
    from orders.models import Order
    from support.services import hold_after_refusal, is_blocked

    order = make_order(make_shop(), status="failed")
    Order.objects.filter(pk=order.pk).update(customer=customer)
    order.refresh_from_db()
    hold_after_refusal(order)
    assert Strike.objects.filter(user=customer, reason="refused").count() == 1
    assert not is_blocked(customer.account.mobile)


def test_my_tier_endpoint(api, customer) -> None:
    for day in range(3):
        delivered(customer, days_ago=day)
    data = api(customer).get("/api/me/tier").json()
    assert data["tier"] == "basic"
    assert data["next_tier"] == "silver"
    assert data["orders_to_next"] == 2
    assert data["strikes"] == 0


def test_nightly_job_stores_the_tier(customer) -> None:
    from accounts.tasks import recompute_tiers

    for day in range(5):
        delivered(customer, days_ago=day)
    recompute_tiers()
    customer.account.refresh_from_db()
    assert customer.account.tier == "silver"
