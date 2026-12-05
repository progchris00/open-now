"""Offer each order to one rider at a time (S3-09.1) and assign by hand
(S3-10.1).

Rules (plan 6.4):
- When the shop marks an order Ready, the nearest online, approved rider in
  the shop's area with enough cash to pay the shop (items + service fee,
  less any discount) and no other active order gets the offer.
- The rider has offer_minutes to accept or decline; declined or expired, it
  moves to the next rider. After offer_max_tries it goes to the admins
  (needs_dispatch) and the customer sees "Finding a rider".
- Only one rider sees an offer at a time; accepting locks the order, so two
  riders can never take the same one.
- An admin can assign any approved rider by hand.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from uuid import uuid4

import pytest

from .conftest import make_product, make_shop, make_user


@pytest.fixture
def offer_settings(set_settings):
    set_settings(
        offer_minutes=2,
        offer_max_tries=3,
        service_fee_per_order=5,
        delivery_base_fee=39,
        delivery_per_km=10,
        accept_minutes=15,
    )


@pytest.fixture
def shop(area, food, offer_settings):
    return make_shop(area, food, name="Ready shop")


def make_rider(area, *, cash="1000.00", km_east=0.0, online=True):
    from django.contrib.gis.geos import Point

    from riders.models import Rider

    user = make_user("rider")
    center = area.center
    return Rider.objects.create(
        user=user,
        area=area,
        status="approved",
        online=online,
        cash_on_hand=Decimal(cash),
        location=Point(center.x + 0.00915 + km_east * 0.00915, center.y, srid=4326),
    )


@pytest.fixture
def ready_order(shop):
    """A Ready order: 535 items, 5 fee, so the rider pays the shop 540."""
    from orders.services import CartLine, place_order
    from orders.transitions import transition

    product = make_product(shop, "Adobo", "535.00")
    customer = make_user("customer")
    order, _ = place_order(
        customer=customer,
        lines=[CartLine(product_id=product.pk, quantity=1)],
        distance_km=Decimal("2"),
        bill=Decimal("1000.00"),
        payment_method="cod",
        idempotency_key=uuid4().hex,
    )
    # C3: the customer confirmed with the SMS code.
    from orders.codes import mark_confirmed

    order = mark_confirmed(order.pk)
    for status in ("accepted", "preparing", "ready"):
        transition(order_id=order.pk, to=status, by=shop.owner)
    order.refresh_from_db()
    return order


def offer(order):
    from riders.dispatch import offer_next

    return offer_next(order.pk)


def test_pickup_amount_is_items_and_fee(ready_order) -> None:
    from riders.dispatch import pickup_amount

    assert pickup_amount(ready_order) == Decimal("540.00")


def test_nearest_rider_with_enough_cash_gets_the_offer(ready_order, area) -> None:
    far = make_rider(area, km_east=5)
    near = make_rider(area, km_east=1)
    make_rider(area, km_east=0, cash="100.00")  # too little cash
    make_rider(area, km_east=0, online=False)

    first = offer(ready_order)

    assert first.rider == near
    assert first.result == "pending"
    assert first.expires_at - first.sent_at == timedelta(minutes=2)
    assert far != near


def test_riders_of_other_areas_or_busy_are_skipped(ready_order, area, shop) -> None:
    from django.contrib.gis.geos import Point

    from catalog.models import Area
    from orders.models import Order

    elsewhere = Area.objects.create(
        name=f"Elsewhere {uuid4().hex[:6]}", province="Aklan", center=Point(122.3, 11.7)
    )
    make_rider(elsewhere)
    busy = make_rider(area, km_east=0)
    Order.objects.filter(pk=ready_order.pk).update(rider=None)
    other = Order.objects.create(
        **{
            f: getattr(ready_order, f)
            for f in (
                "customer_id",
                "shop_id",
                "items_total",
                "delivery_fee",
                "service_fee",
                "discount",
                "total",
                "bill",
                "change",
            )
        },
        status="with_rider",
        rider=busy,
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
    )
    free = make_rider(area, km_east=3)

    assert offer(ready_order).rider == free
    assert other.rider == busy


def test_only_one_pending_offer_at_a_time(ready_order, area) -> None:
    make_rider(area)
    make_rider(area, km_east=1)

    first = offer(ready_order)
    assert offer(ready_order) == first


def test_decline_moves_to_the_next_rider(ready_order, area) -> None:
    from riders.dispatch import decline_offer

    near = make_rider(area)
    next_one = make_rider(area, km_east=2)
    first = offer(ready_order)
    assert first.rider == near

    second = decline_offer(first, near)

    assert second.rider == next_one
    first.refresh_from_db()
    assert first.result == "declined"


def test_expired_offer_moves_on(ready_order, area) -> None:
    from django.utils import timezone

    from riders.dispatch import expire_offer
    from riders.models import Offer

    make_rider(area)
    next_one = make_rider(area, km_east=2)
    first = offer(ready_order)
    Offer.objects.filter(pk=first.pk).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )

    second = expire_offer(first.pk)

    assert second.rider == next_one
    first.refresh_from_db()
    assert first.result == "expired"


def test_expire_does_nothing_once_answered(ready_order, area) -> None:
    from riders.dispatch import accept_offer, expire_offer

    rider = make_rider(area)
    first = offer(ready_order)
    accept_offer(first, rider)

    assert expire_offer(first.pk) is None


def test_after_max_tries_it_goes_to_the_admins(ready_order, area, set_settings) -> None:
    from riders.dispatch import decline_offer

    set_settings(offer_max_tries=2)
    riders = [make_rider(area, km_east=i) for i in range(3)]
    first = offer(ready_order)
    second = decline_offer(first, riders[0])
    assert decline_offer(second, riders[1]) is None

    ready_order.refresh_from_db()
    assert ready_order.needs_dispatch is True


def test_no_rider_at_all_goes_to_the_admins(ready_order) -> None:
    assert offer(ready_order) is None
    ready_order.refresh_from_db()
    assert ready_order.needs_dispatch is True


def test_accept_assigns_the_rider_and_is_audited(ready_order, area) -> None:
    from audit.models import AuditLog
    from riders.dispatch import accept_offer

    rider = make_rider(area)
    first = offer(ready_order)

    accept_offer(first, rider)

    ready_order.refresh_from_db()
    assert ready_order.rider == rider
    assert AuditLog.objects.filter(
        what="order.rider_assigned", target_id=str(ready_order.pk)
    ).exists()


def test_only_the_offered_rider_can_accept(ready_order, area) -> None:
    from riders.dispatch import OfferError, accept_offer

    make_rider(area)
    intruder = make_rider(area, km_east=4)
    first = offer(ready_order)

    with pytest.raises(OfferError):
        accept_offer(first, intruder)


def test_expired_offer_cannot_be_accepted(ready_order, area) -> None:
    from django.utils import timezone

    from riders.dispatch import OfferError, accept_offer
    from riders.models import Offer

    rider = make_rider(area)
    first = offer(ready_order)
    Offer.objects.filter(pk=first.pk).update(
        expires_at=timezone.now() - timedelta(seconds=1)
    )
    first.refresh_from_db()

    with pytest.raises(OfferError):
        accept_offer(first, rider)


def test_ready_starts_dispatch(ready_order, area, monkeypatch) -> None:
    from orders.tasks import order_status_changed
    from riders import dispatch

    started = []
    monkeypatch.setattr(
        dispatch, "offer_next", lambda order_id: started.append(order_id)
    )

    order_status_changed(ready_order.pk, "ready")

    assert started == [ready_order.pk]


# --- Rider API ----------------------------------------------------------------------


def test_rider_sees_and_accepts_the_offer(api, ready_order, area) -> None:
    rider = make_rider(area)
    offer(ready_order)

    current = api(rider.user).get("/api/rider/offer").json()
    assert current["offer"]["order_id"] == ready_order.pk
    assert current["offer"]["cash_needed"] == "540.00"
    assert current["offer"]["fee"] == str(ready_order.delivery_fee)
    assert "customer_mobile" not in str(current)

    accepted = api(rider.user).post(
        f"/api/rider/offers/{current['offer']['id']}/accept"
    )
    assert accepted.status_code == 200, accepted.content
    task = api(rider.user).get("/api/rider/task").json()
    assert task["order"]["id"] == ready_order.pk


def test_rider_declines_through_the_api(api, ready_order, area) -> None:
    rider = make_rider(area)
    first = offer(ready_order)

    response = api(rider.user).post(f"/api/rider/offers/{first.pk}/decline")

    assert response.status_code == 200
    assert api(rider.user).get("/api/rider/offer").json()["offer"] is None


def test_another_riders_offer_is_404(api, ready_order, area) -> None:
    make_rider(area)
    other = make_rider(area, km_east=5)
    first = offer(ready_order)

    assert (
        api(other.user).post(f"/api/rider/offers/{first.pk}/accept").status_code == 404
    )


def test_no_task_without_an_order(api, area, offer_settings) -> None:
    rider = make_rider(area)

    assert api(rider.user).get("/api/rider/task").json() == {"order": None}


# --- Admin --------------------------------------------------------------------------


def test_admin_lists_orders_waiting_for_a_rider(api, ready_order) -> None:
    offer(ready_order)  # nobody online: needs_dispatch

    rows = api(make_user("admin")).get("/api/admin/dispatch").json()
    assert ready_order.pk in [row["id"] for row in rows]


def test_admin_assigns_a_rider_by_hand(api, ready_order, area) -> None:
    from riders.models import Offer

    first_rider = make_rider(area)
    offer(ready_order)
    chosen = make_rider(area, km_east=6)

    response = api(make_user("admin")).post(
        f"/api/admin/orders/{ready_order.pk}/assign",
        {"rider": chosen.pk},
        format="json",
    )

    assert response.status_code == 200, response.content
    ready_order.refresh_from_db()
    assert ready_order.rider == chosen and ready_order.needs_dispatch is False
    assert Offer.objects.get(order=ready_order, rider=first_rider).result == "withdrawn"


def test_admin_cannot_assign_twice(api, ready_order, area) -> None:
    from riders.dispatch import accept_offer

    rider = make_rider(area)
    accept_offer(offer(ready_order), rider)

    response = api(make_user("admin")).post(
        f"/api/admin/orders/{ready_order.pk}/assign",
        {"rider": make_rider(area, km_east=2).pk},
        format="json",
    )
    assert response.status_code == 409
