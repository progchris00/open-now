"""UI22-1: Cash & payments: true counts, search, and the tiles' summary."""

from __future__ import annotations

from decimal import Decimal

import pytest

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_money import URL, record
from ops.tests.test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


@pytest.fixture
def shop(set_settings):
    return make_shop(name="Lola's Kitchen")


def test_pages_carry_the_true_count(api, admin, shop) -> None:
    for _ in range(55):
        make_order(
            shop, status="new", payment_method="online", payment_status="disputed"
        )
    page = api(admin).get(f"{URL}/payments").json()
    assert page["count"] == 55 and len(page["results"]) == 50
    make_order(shop, status="failed")
    assert api(admin).get(f"{URL}/returns").json()["count"] == 1


def test_search_by_order_or_shop(api, admin, shop) -> None:
    other = make_shop(name="Kape Kalibo")
    a = make_order(
        shop, status="new", payment_method="online", payment_status="disputed"
    )
    b = make_order(
        other, status="new", payment_method="online", payment_status="disputed"
    )
    client = api(admin)
    by_shop = client.get(f"{URL}/payments", {"q": "kape"}).json()
    assert [r["id"] for r in by_shop["results"]] == [b.pk] and by_shop["count"] == 1
    by_id = client.get(f"{URL}/payments", {"q": f"#{a.pk}"}).json()
    assert [r["id"] for r in by_id["results"]] == [a.pk]
    failed = make_order(other, status="failed")
    rows = client.get(f"{URL}/returns", {"q": "kape"}).json()["results"]
    assert [r["id"] for r in rows] == [failed.pk]


def test_summary_for_the_tiles(api, admin, shop) -> None:
    from riders.models import Rider

    make_order(shop, status="new", payment_method="online", payment_status="disputed")
    make_order(shop, status="failed")
    paid = make_order(shop, status="delivered")
    record(paid, "customer_payment", "250.00", "customer", "rider")
    rider_user = make_user("rider")
    Rider.objects.create(
        user=rider_user,
        area=shop.area,
        status="approved",
        cash_on_hand=Decimal("120.00"),
    )
    data = api(admin).get(f"{URL}/summary").json()
    assert data["payments_to_check"] == 1
    assert data["returns_waiting"] == 1
    assert data["cash_problems"] >= 0
    assert Decimal(data["cash_with_riders"]) >= Decimal("120.00")
    assert Decimal(data["collected_today"]) >= Decimal("250.00")


def test_summary_admins_only(api, shop) -> None:
    assert api(make_user("customer")).get(f"{URL}/summary").status_code == 403
