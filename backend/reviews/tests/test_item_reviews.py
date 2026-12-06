"""V1: item reviews, from what was really ordered (API and data only).

- POST /api/orders/{id}/review takes items: [{order_item_id, rating, comment}]
  for items on that order only (400 otherwise); one review per order item.
- GET /api/products/{id}/reviews: average and count only after
  review_min_count ratings; hidden reviews don't count; latest 10.
- GET /api/merchant/products/ratings: the shop's averages per product.
"""

from __future__ import annotations

from decimal import Decimal

import pytest

from catalog.tests.factories import make_product, make_shop, make_user
from reviews.tests.test_reviews import make_order, review


@pytest.fixture
def shop(set_settings):
    set_settings(review_min_count=2, review_window_days=7)
    return make_shop(name="Lola's Kitchen")


@pytest.fixture
def adobo(shop):
    return make_product(shop, "Chicken adobo", "100.00")


def customer():
    user = make_user("customer")
    user.account.name = "Ana Cruz"
    user.account.save(update_fields=["name"])
    return user


def order_with(shop, product, user):
    from orders.models import OrderItem

    order = make_order(shop, user)
    item = OrderItem.objects.create(
        order=order,
        product=product,
        name=product.name,
        unit_price=Decimal("100.00"),
        quantity=1,
        line_total=Decimal("100.00"),
    )
    return order, item


def test_rate_an_item_on_the_order(api, shop, adobo) -> None:
    user = customer()
    order, item = order_with(shop, adobo, user)
    reply = review(
        api,
        user,
        order,
        items=[{"order_item_id": item.pk, "rating": 4, "comment": "Tender"}],
    )
    assert reply.status_code == 201, reply.content
    from reviews.models import ItemReview

    row = ItemReview.objects.get()
    assert (row.product_id, row.rating, row.comment) == (adobo.pk, 4, "Tender")


def test_only_items_on_that_order(api, shop, adobo) -> None:
    user = customer()
    order, _ = order_with(shop, adobo, user)
    _, other_item = order_with(shop, adobo, customer())
    reply = review(
        api, user, order, items=[{"order_item_id": other_item.pk, "rating": 5}]
    )
    assert reply.status_code == 400


def test_product_summary_needs_min_count_and_skips_hidden(api, shop, adobo) -> None:
    from reviews.models import Review
    from reviews.services import hide

    url = f"/api/products/{adobo.pk}/reviews"
    first, item = order_with(shop, adobo, customer())
    review(api, first.customer, first, items=[{"order_item_id": item.pk, "rating": 5}])
    assert api().get(url).json()["average"] is None
    second, item2 = order_with(shop, adobo, customer())
    review(
        api, second.customer, second, items=[{"order_item_id": item2.pk, "rating": 3}]
    )
    data = api().get(url).json()
    assert data["average"] == "4.0" and data["count"] == 2
    assert data["reviews"][0]["name"] in ("Ana C.",)
    hide(Review.objects.get(order=second), "Spam", by=make_user("admin"))
    assert api().get(url).json()["average"] is None


def test_merchant_sees_product_ratings(api, shop, adobo) -> None:
    for rating in (5, 4):
        order, item = order_with(shop, adobo, customer())
        review(
            api,
            order.customer,
            order,
            items=[{"order_item_id": item.pk, "rating": rating}],
        )
    rows = api(shop.owner).get("/api/merchant/products/ratings").json()
    assert rows == [
        {"product_id": adobo.pk, "name": "Chicken adobo", "average": "4.5", "count": 2}
    ]
    other = make_shop(name="Other")
    assert api(other.owner).get("/api/merchant/products/ratings").json() == []
