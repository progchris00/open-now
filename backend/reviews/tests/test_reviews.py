"""C9: order tabs and reviews.

- GET /api/orders?group=active|delivered|cancelled|to_review, 20 a page,
  older pages with ?before=<id>. GET /api/orders/counts gives to_review.
- POST /api/orders/{id}/review {shop_rating 1-5, rider_rating?, comment}:
  only the customer of a delivered order, within review_window_days, once.
  PATCH edits it once within 24 hours.
- The shop replies once; admins hide with a reason.
- GET /api/shops/{id}/reviews: average and count only from review_min_count
  reviews; names are first name + last initial; rider ratings never shown.
- GET /api/rider/rating: the rider's own average.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user


def make_order(shop, customer, status="delivered", **extra):
    from ops.tests.test_ops import make_order as base
    from orders.models import Order, OrderStatusHistory

    order = base(shop, status=status, **extra)
    Order.objects.filter(pk=order.pk).update(customer=customer)
    if status != "new":
        OrderStatusHistory.objects.create(
            order=order,
            status=status,
            reason="Too busy" if status == "rejected" else "",
        )
    order.refresh_from_db()
    return order


@pytest.fixture
def shop(set_settings):
    return make_shop(name="Lola's Kitchen")


@pytest.fixture
def customer(set_settings):
    user = make_user("customer")
    user.account.name = "Ana Cruz"
    user.account.save(update_fields=["name"])
    return user


def review(api, user, order, **body):
    payload = {"shop_rating": 5, "comment": "Masarap!", **body}
    return api(user).post(f"/api/orders/{order.pk}/review", payload, format="json")


def test_groups(api, shop, customer) -> None:
    active = make_order(shop, customer, status="preparing")
    done = make_order(shop, customer)
    gone = make_order(shop, customer, status="rejected")

    def ids(group):
        rows = api(customer).get("/api/orders", {"group": group}).json()
        return [row["id"] for row in rows]

    assert ids("active") == [active.pk]
    assert ids("delivered") == [done.pk]
    assert ids("cancelled") == [gone.pk]
    assert ids("to_review") == [done.pk]
    assert api(customer).get("/api/orders/counts").json() == {"to_review": 1}


def test_pages_of_twenty(api, shop, customer) -> None:
    orders = [make_order(shop, customer) for _ in range(23)]
    first = api(customer).get("/api/orders", {"group": "delivered"}).json()
    assert len(first) == 20
    rest = (
        api(customer)
        .get("/api/orders", {"group": "delivered", "before": first[-1]["id"]})
        .json()
    )
    assert len(rest) == 3 and rest[-1]["id"] == orders[0].pk


def test_review_a_delivered_order_once(api, shop, customer) -> None:
    order = make_order(shop, customer)
    assert review(api, customer, order).status_code == 201
    assert review(api, customer, order).status_code == 409
    rows = api(customer).get("/api/orders", {"group": "to_review"}).json()
    assert rows == []


def test_only_delivered_and_only_yours(api, shop, customer) -> None:
    assert (
        review(
            api, customer, make_order(shop, customer, status="cancelled")
        ).status_code
        == 409
    )
    stranger = make_user("customer")
    assert review(api, stranger, make_order(shop, customer)).status_code == 404


def test_rating_range(api, shop, customer) -> None:
    order = make_order(shop, customer)
    assert review(api, customer, order, shop_rating=6).status_code == 400


def test_window(api, shop, customer, set_settings) -> None:
    from orders.models import OrderStatusHistory

    set_settings(review_window_days=7)
    order = make_order(shop, customer)
    OrderStatusHistory.objects.filter(order=order).update(
        changed_at=timezone.now() - timedelta(days=8)
    )
    reply = review(api, customer, order)
    assert reply.status_code == 409
    assert reply.json()["code"] == "review_window_over"


def test_edit_once_within_a_day(api, shop, customer) -> None:
    from reviews.models import Review

    order = make_order(shop, customer)
    review(api, customer, order)
    url = f"/api/orders/{order.pk}/review"
    assert (
        api(customer).patch(url, {"shop_rating": 4}, format="json").status_code == 200
    )
    assert (
        api(customer).patch(url, {"shop_rating": 3}, format="json").status_code == 409
    )
    Review.objects.filter(order=order).update(edited_at=None)
    Review.objects.filter(order=order).update(
        created_at=timezone.now() - timedelta(hours=25)
    )
    assert (
        api(customer).patch(url, {"shop_rating": 3}, format="json").status_code == 409
    )


def test_average_only_from_the_minimum(api, shop, set_settings) -> None:
    set_settings(review_min_count=3)
    url = f"/api/shops/{shop.pk}/reviews"
    for rating in (5, 4):
        buyer = make_user("customer")
        review(api, buyer, make_order(shop, buyer), shop_rating=rating, rider_rating=1)
    body = api().get(url).json()
    assert body["average"] is None and body["count"] is None
    buyer = make_user("customer")
    review(api, buyer, make_order(shop, buyer), shop_rating=3)
    body = api().get(url).json()
    assert body["average"] == "4.0" and body["count"] == 3
    assert all("rider_rating" not in row for row in body["reviews"])


def test_names_are_short(api, shop, customer, set_settings) -> None:
    set_settings(review_min_count=1)
    review(api, customer, make_order(shop, customer))
    row = api().get(f"/api/shops/{shop.pk}/reviews").json()["reviews"][0]
    assert row["name"] == "Ana C."


def test_shop_replies_once_and_admin_hides(api, shop, customer, set_settings) -> None:
    set_settings(review_min_count=1)
    order = make_order(shop, customer)
    rid = review(api, customer, order).json()["id"]
    url = f"/api/merchant/reviews/{rid}/reply"
    assert (
        api(shop.owner).post(url, {"reply": "Salamat!"}, format="json").status_code
        == 200
    )
    assert (
        api(shop.owner).post(url, {"reply": "Again"}, format="json").status_code == 409
    )
    other = make_shop(name="Other")
    assert api(other.owner).post(url, {"reply": "x"}, format="json").status_code == 404

    admin = make_user("admin")
    hide = f"/api/admin/reviews/{rid}/hide"
    assert api(admin).post(hide, {"reason": ""}, format="json").status_code == 400
    assert api(admin).post(hide, {"reason": "Abuse"}, format="json").status_code == 200
    assert api().get(f"/api/shops/{shop.pk}/reviews").json()["reviews"] == []


def test_rider_sees_only_their_own_average(api, shop, customer) -> None:
    from riders.models import Rider

    rider_user = make_user("rider")
    rider = Rider.objects.filter(user=rider_user).first() or Rider.objects.create(
        user=rider_user, status="approved", area=shop.area
    )
    order = make_order(shop, customer, rider=rider)
    review(api, customer, order, rider_rating=4)
    assert api(rider_user).get("/api/rider/rating").json() == {
        "average": "4.0",
        "count": 1,
    }
