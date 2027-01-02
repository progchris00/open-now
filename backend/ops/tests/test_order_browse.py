"""UI9-2: the admin orders list, filtered on the server and paged."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from .conftest import make_shop, make_user
from .test_ops import make_order

URL = "/api/admin/orders/browse"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def ids(body) -> set[int]:
    return {row["id"] for row in body["results"]}


def test_rows_carry_customer_location_and_status(api, admin, area, food) -> None:
    order = make_order(
        make_shop(area, food, name="Kape"),
        customer_name="Ana Cruz",
        barangay="Poblacion",
    )
    body = api(admin).get(URL, {"q": "Ana"}).json()
    row = next(r for r in body["results"] if r["id"] == order.pk)
    assert row["customer_name"] == "Ana Cruz"
    assert row["customer_mobile"] == "+639171234567"
    assert row["barangay"] == "Poblacion"
    assert row["status"] == "new" and row["shop_name"] == "Kape"
    assert "needs_rider" in row and "payment_method" in row


def test_filters(api, admin, area, food) -> None:
    from catalog.tests.factories import make_area
    from orders.models import Order

    other_area = make_area(name="Elsewhere")
    here = make_shop(area, food, name="Here")
    there = make_shop(other_area, food, name="There")
    delivered = make_order(here, status="delivered")
    cancelled = make_order(there, status="cancelled")
    waiting = make_order(here, status="ready")
    Order.objects.filter(pk=waiting.pk).update(needs_dispatch=True)
    old = make_order(here, status="delivered")
    Order.objects.filter(pk=old.pk).update(
        created_at=timezone.now() - timedelta(days=10)
    )
    client = api(admin)

    assert ids(client.get(URL, {"status": "delivered"}).json()) >= {
        delivered.pk,
        old.pk,
    }
    assert cancelled.pk not in ids(client.get(URL, {"status": "delivered"}).json())
    assert ids(client.get(URL, {"area": other_area.pk}).json()) == {cancelled.pk}
    assert ids(client.get(URL, {"shop": there.pk}).json()) == {cancelled.pk}
    assert waiting.pk in ids(client.get(URL, {"view": "needs_rider"}).json())
    assert delivered.pk not in ids(client.get(URL, {"view": "needs_rider"}).json())
    assert cancelled.pk in ids(client.get(URL, {"view": "ended"}).json())
    today = timezone.localdate().isoformat()
    recent = ids(client.get(URL, {"from": today, "to": today, "shop": here.pk}).json())
    assert old.pk not in recent and delivered.pk in recent


def test_paging_and_counts(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    for _ in range(3):
        make_order(shop)
    body = api(admin).get(URL, {"shop": shop.pk, "page_size": 2}).json()
    assert body["count"] == 3 and len(body["results"]) == 2
    second = api(admin).get(URL, {"shop": shop.pk, "page_size": 2, "page": 2}).json()
    assert len(second["results"]) == 1
    assert "needs_rider" in body["views"]


def test_bad_values_and_admin_only(api, admin) -> None:
    assert api(admin).get(URL, {"status": "nope"}).status_code == 400
    assert api(admin).get(URL, {"from": "yesterday"}).status_code == 400
    assert api(make_user("customer")).get(URL).status_code == 403
