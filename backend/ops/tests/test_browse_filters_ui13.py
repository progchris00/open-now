"""UI13-3: new orders filters: rider, Senior/PWD discount, total, delivered date."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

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


def test_rider_filter_and_no_rider(api, admin, area, food) -> None:
    from riders.models import Rider

    shop = make_shop(area, food)
    rider = Rider.objects.create(user=make_user("rider"), area=area, status="approved")
    with_rider = make_order(shop, status="picked_up", rider=rider)
    without = make_order(shop)
    client = api(admin)
    assert ids(client.get(URL, {"rider": rider.pk, "shop": shop.pk}).json()) == {
        with_rider.pk
    }
    assert ids(client.get(URL, {"rider": "none", "shop": shop.pk}).json()) == {
        without.pk
    }
    assert client.get(URL, {"rider": "x"}).status_code == 400


def test_discount_filter(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    senior = make_order(shop, senior_pwd=True)
    plain = make_order(shop)
    client = api(admin)
    assert ids(client.get(URL, {"discount": "1", "shop": shop.pk}).json()) == {
        senior.pk
    }
    assert ids(client.get(URL, {"discount": "0", "shop": shop.pk}).json()) == {plain.pk}


def test_total_range(api, admin, area, food) -> None:
    from orders.models import Order

    shop = make_shop(area, food)
    small = make_order(shop)
    big = make_order(shop)
    Order.objects.filter(pk=big.pk).update(
        items_total=Decimal("855.00"),
        total=Decimal("900.00"),
        bill=Decimal("1000.00"),
        change=Decimal("100.00"),
    )
    client = api(admin)
    assert ids(client.get(URL, {"total_min": "500", "shop": shop.pk}).json()) == {
        big.pk
    }
    assert ids(client.get(URL, {"total_max": "200", "shop": shop.pk}).json()) == {
        small.pk
    }
    assert client.get(URL, {"total_min": "500", "total_max": "100"}).status_code == 400
    assert client.get(URL, {"total_min": "abc"}).status_code == 400


def test_delivered_date_range(api, admin, area, food) -> None:
    from orders.models import OrderStatusHistory

    shop = make_shop(area, food)
    today = make_order(shop, status="delivered")
    OrderStatusHistory.objects.create(order=today, status="delivered")
    old = make_order(shop, status="delivered")
    hist = OrderStatusHistory.objects.create(order=old, status="delivered")
    OrderStatusHistory.objects.filter(pk=hist.pk).update(
        changed_at=timezone.now() - timedelta(days=5)
    )
    make_order(shop)  # not delivered
    day = timezone.localdate().isoformat()
    body = (
        api(admin)
        .get(URL, {"delivered_from": day, "delivered_to": day, "shop": shop.pk})
        .json()
    )
    assert ids(body) == {today.pk}


PREF = "/api/admin/preferences/orders-filters"


def test_filters_preference_defaults_save_and_validation(api, admin) -> None:
    client = api(admin)
    assert client.get(PREF).json() == {
        "filters": ["date", "status", "area", "payment", "problem"]
    }
    body = {"filters": ["rider", "total", "status"]}
    assert client.put(PREF, body, format="json").status_code == 200
    assert client.get(PREF).json() == body
    assert client.put(PREF, {"filters": []}, format="json").status_code == 200
    assert client.get(PREF).json() == {"filters": []}
    bad = [{"filters": ["nope"]}, {"filters": ["rider", "rider"]}]
    for b in bad:
        assert client.put(PREF, b, format="json").status_code == 400
