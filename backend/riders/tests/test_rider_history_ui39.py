"""UI39-4: a rider's own order history. GET /api/rider/orders lists finished
orders (delivered, failed, not collected) newest first, 20 a page with a
cursor, filters on the server (status, dates up to 93 days, payment, search),
and totals for the filtered set. GET /api/rider/orders/<id> is the detail;
GET /api/rider/orders/<id>/photo/<pickup|delivery> the rider's own photos.
Another rider's order is 404. After delivery the customer's name, phone and
street are never returned."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_ops import make_order

URL = "/api/rider/orders"
PRIVATE = {"customer_name", "customer_mobile", "street", "customer"}


@pytest.fixture
def rider(area, set_settings):
    from riders.models import Rider

    return Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", name="Juan"
    )


def _ids(reply) -> set[int]:
    return {row["id"] for row in reply.json()["results"]}


def test_lists_only_my_finished_orders(api, area, food, rider) -> None:
    from riders.models import Rider

    shop = make_shop(area, food)
    done = make_order(shop, status="delivered", rider=rider)
    failed = make_order(shop, status="failed", rider=rider)
    make_order(shop, status="with_rider", rider=rider)
    other = Rider.objects.create(user=make_user("rider"), area=area, status="approved")
    make_order(shop, status="delivered", rider=other)
    reply = api(rider.user).get(URL)
    assert reply.status_code == 200
    assert _ids(reply) == {done.pk, failed.pk}
    body = reply.json()
    assert body["totals"] == {"orders": 2, "fees": "40.00"}
    for row in body["results"]:
        assert not PRIVATE & set(row)


def test_filters(api, area, food, rider) -> None:
    from orders.models import Order

    shop = make_shop(area, food, name="Lola's Kitchen")
    other_shop = make_shop(area, food, name="Kape Ni Juan")
    cash = make_order(shop, status="delivered", rider=rider)
    online = make_order(
        other_shop, status="delivered", rider=rider, payment_method="online"
    )
    returned = make_order(shop, status="failed", rider=rider)
    old = make_order(shop, status="delivered", rider=rider)
    Order.objects.filter(pk=old.pk).update(
        created_at=timezone.now() - timedelta(days=40)
    )
    client = api(rider.user)
    get = lambda **q: _ids(client.get(URL, q))  # noqa: E731
    assert get(status="delivered") == {cash.pk, online.pk}
    assert get(status="returned") == {returned.pk}
    assert get(payment="online") == {online.pk}
    assert get(q="lola") == {cash.pk, returned.pk}
    assert get(q=str(online.pk)) == {online.pk}
    # The default window is this month; older needs dates.
    assert old.pk not in get()
    start = (timezone.localdate() - timedelta(days=60)).isoformat()
    assert old.pk in get(start=start)


def test_bad_range_is_refused(api, rider) -> None:
    client = api(rider.user)
    today = timezone.localdate()
    reply = client.get(URL, {"start": (today - timedelta(days=200)).isoformat()})
    assert reply.status_code == 400 and reply.json()["code"] == "bad_range"
    reply = client.get(
        URL,
        {"start": today.isoformat(), "end": (today - timedelta(days=1)).isoformat()},
    )
    assert reply.status_code == 400


def test_pages_with_a_cursor(api, area, food, rider) -> None:
    shop = make_shop(area, food)
    for _ in range(25):
        make_order(shop, status="delivered", rider=rider)
    client = api(rider.user)
    first = client.get(URL).json()
    assert len(first["results"]) == 20 and first["next_before"]
    second = client.get(URL, {"before": first["next_before"]}).json()
    assert len(second["results"]) == 5 and second["next_before"] is None
    assert first["totals"]["orders"] == 25


def test_list_is_a_fixed_number_of_queries(api, area, food, rider) -> None:
    shop = make_shop(area, food)
    for _ in range(20):
        make_order(shop, status="delivered", rider=rider)
    client = api(rider.user)
    client.get(URL)
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    with CaptureQueriesContext(connection) as queries:
        assert client.get(URL).status_code == 200
    assert len(queries) <= 8, [q["sql"][:80] for q in queries]


def test_detail_is_mine_only_and_private(api, area, food, rider) -> None:
    from orders.models import OrderStatusHistory
    from riders.models import Rider

    shop = make_shop(area, food)
    order = make_order(
        shop,
        status="delivered",
        rider=rider,
        customer_name="Maria",
        street="12 Rizal St",
        barangay="Mabini",
        landmark="Blue gate",
    )
    OrderStatusHistory.objects.create(order=order, status="delivered")
    detail = api(rider.user).get(f"{URL}/{order.pk}")
    assert detail.status_code == 200
    data = detail.json()
    assert not PRIVATE & set(data)
    assert (
        data["dropoff_barangay"] == "Mabini" and data["dropoff_landmark"] == "Blue gate"
    )
    assert [step["status"] for step in data["timeline"]][-1] == "delivered"
    assert data["fee"] == "40.00" and data["payment_method"] == "cod"
    assert "pickup_amount" in data and "door_amount" in data and "return_fee" in data
    other = Rider.objects.create(user=make_user("rider"), area=area, status="approved")
    assert api(other.user).get(f"{URL}/{order.pk}").status_code == 404


def test_photos_are_mine_only(api, area, food, rider) -> None:
    from riders.models import Rider

    shop = make_shop(area, food)
    order = make_order(shop, status="delivered", rider=rider)
    assert api(rider.user).get(f"{URL}/{order.pk}/photo/pickup").status_code == 404
    other = Rider.objects.create(user=make_user("rider"), area=area, status="approved")
    assert api(other.user).get(f"{URL}/{order.pk}/photo/delivery").status_code == 404
    assert api(rider.user).get(f"{URL}/{order.pk}/photo/nope").status_code == 404
