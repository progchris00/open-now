"""T3: Balik Suki, each shop's own points and rewards (app loyalty).

- The shop turns it on with "1 point for every ₱__ of items" (at least
  suki_min_peso_per_point) and tier multipliers up to suki_max_multiplier.
- Delivered: points = (items_total - discount) / peso_per_point x tier
  multiplier, rounded down; pending for suki_pending_hours, then usable.
  A complaint resolved with a refund reverses them.
- Redeem at placement (reward_id): points held, spent on delivery, released
  if cancelled/rejected/failed. One reward per order; limits per month.
- PointsEntry is append-only. Points expire after suki_points_expire_days.
  A shop leaving the program lets customers redeem for suki_wind_down_days.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone


@pytest.fixture
def suki(set_settings, shop, customer):
    from uuid import uuid4

    from accounts.models import Account
    from loyalty.models import Program

    set_settings(
        suki_min_peso_per_point=10,
        suki_max_multiplier=2,
        suki_pending_hours=24,
        suki_points_expire_days=365,
        suki_wind_down_days=30,
        open_orders_new=5,
        open_orders_regular=5,
    )
    Account.objects.get_or_create(
        user=customer, defaults={"mobile": "+639" + str(uuid4().int)[:9]}
    )
    return Program.objects.create(
        shop=shop,
        active=True,
        peso_per_point=Decimal("10"),
        gold_multiplier=Decimal("2"),
    )


def deliver(order):
    from orders.models import Order
    from orders.transitions import transition

    Order.objects.filter(pk=order.pk).update(status="with_rider")
    return transition(order_id=order.pk, to="delivered", by=None)[0]


def give(shop, customer, points):
    """Usable points, as if earned long ago."""
    from loyalty.models import PointsEntry

    PointsEntry.objects.create(
        shop=shop,
        customer=customer,
        kind="adjust",
        points=points,
        available_at=timezone.now() - timedelta(days=1),
    )


def test_earn_after_delivery_then_pending(suki, place, shop, customer) -> None:
    from loyalty.services import balance

    order, _ = place()  # 535 of items
    deliver(order)
    assert balance(shop, customer) == {"available": 0, "pending": 53}
    later = timezone.now() + timedelta(hours=25)
    assert balance(shop, customer, now=later)["available"] == 53


def test_tier_multiplier(suki, place, shop, customer) -> None:
    from accounts.models import Account
    from loyalty.services import balance

    Account.objects.filter(user=customer).update(tier="gold")
    order, _ = place()
    deliver(order)
    assert balance(shop, customer)["pending"] == 107


def test_refund_reverses_points(suki, place, shop, customer) -> None:
    from loyalty.services import balance
    from support.models import Complaint
    from support.services import resolve

    order, _ = place()
    deliver(order)
    complaint = Complaint.objects.create(
        order=order, reported_by=customer, type="missing_item", details="No rice"
    )
    resolve(complaint, "Refunded", by=None, refund=True)
    assert balance(shop, customer)["pending"] == 0


def test_redeem_holds_spends_and_releases(suki, place, shop, customer, menu) -> None:
    from loyalty.models import Reward
    from loyalty.services import balance
    from orders.transitions import transition

    reward = Reward.objects.create(shop=shop, product=menu["adobo"], points=50)
    give(shop, customer, 120)
    order, _ = place(reward_id=reward.pk)
    assert order.reward_id == reward.pk
    assert balance(shop, customer)["available"] == 70
    transition(order_id=order.pk, to="rejected", by=shop.owner, reason="Sold out")
    assert balance(shop, customer)["available"] == 120

    order, _ = place(reward_id=reward.pk)
    deliver(order)
    assert balance(shop, customer)["available"] == 70


def test_not_enough_points_or_limits(suki, place, shop, customer, menu) -> None:
    from loyalty.models import Reward
    from orders.services import PlacementError

    reward = Reward.objects.create(
        shop=shop, product=menu["adobo"], points=50, per_month=1
    )
    with pytest.raises(PlacementError):
        place(reward_id=reward.pk)
    give(shop, customer, 500)
    place(reward_id=reward.pk)
    with pytest.raises(PlacementError) as refused:
        place(reward_id=reward.pk)
    assert "this month" in str(refused.value)


def test_entries_are_append_only(suki, shop, customer) -> None:
    from loyalty.models import PointsEntry

    give(shop, customer, 10)
    entry = PointsEntry.objects.get()
    entry.points = 999
    with pytest.raises(PermissionError):
        entry.save()
    with pytest.raises(PermissionError):
        PointsEntry.objects.all().delete()


def test_expiry(suki, shop, customer) -> None:
    from loyalty.models import PointsEntry
    from loyalty.services import balance, expire_points

    PointsEntry.objects.create(
        shop=shop,
        customer=customer,
        kind="earn",
        points=40,
        available_at=timezone.now() - timedelta(days=400),
    )
    give(shop, customer, 10)
    assert expire_points(now=timezone.now() + timedelta(days=1)) == 40
    assert balance(shop, customer)["available"] == 10


def test_wind_down(suki, place, shop, customer, menu) -> None:
    from loyalty.models import Reward
    from orders.services import PlacementError

    reward = Reward.objects.create(shop=shop, product=menu["adobo"], points=10)
    give(shop, customer, 100)
    suki.active = False
    suki.left_at = timezone.now() - timedelta(days=31)
    suki.save()
    with pytest.raises(PlacementError):
        place(reward_id=reward.pk)
    suki.left_at = timezone.now() - timedelta(days=5)
    suki.save()
    order, _ = place(reward_id=reward.pk)
    assert order.reward_id == reward.pk


def test_own_shop_earns_nothing(suki, shop) -> None:
    from loyalty.services import earn
    from ops.tests.test_ops import make_order
    from orders.models import Order

    order = make_order(shop, status="delivered")
    Order.objects.filter(pk=order.pk).update(customer=shop.owner)
    order.refresh_from_db()
    assert earn(order) == 0


def test_program_settings_within_bounds(suki, api, merchant) -> None:
    url = "/api/merchant/balik-suki"
    bad = api(merchant).put(url, {"active": True, "peso_per_point": "5"}, format="json")
    assert bad.status_code == 400
    ok = api(merchant).put(
        url,
        {"active": True, "peso_per_point": "20", "gold_multiplier": "1.5"},
        format="json",
    )
    assert ok.status_code == 200, ok.content
    too_much = api(merchant).put(
        url,
        {"active": True, "peso_per_point": "20", "gold_multiplier": "3"},
        format="json",
    )
    assert too_much.status_code == 400


def test_customer_sees_points_and_rewards(suki, api, shop, customer, menu) -> None:
    from loyalty.models import Reward

    Reward.objects.create(shop=shop, product=menu["adobo"], points=50)
    give(shop, customer, 120)
    data = api(customer).get(f"/api/shops/{shop.pk}/suki").json()
    assert data["available"] == 120
    assert data["rewards"][0]["product_name"] == "Chicken adobo"
    mine = api(customer).get("/api/me/points").json()
    assert mine[0]["shop_name"] == shop.name and mine[0]["available"] == 120
