"""UI49: Cash & payments lists filter by the day the order was placed."""

from __future__ import annotations

from datetime import datetime, time, timedelta

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_money import URL
from ops.tests.test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def placed(order, day):
    from orders.models import Order

    when = datetime.combine(day, time(23, 30), timezone.get_current_timezone())
    Order.objects.filter(pk=order.pk).update(created_at=when)


def test_payments_and_returns_filter_by_placed_day(api, admin, set_settings) -> None:
    shop = make_shop(name="Lola's Kitchen")
    today = timezone.localdate()
    old = make_order(
        shop, status="new", payment_method="online", payment_status="disputed"
    )
    new = make_order(
        shop, status="new", payment_method="online", payment_status="disputed"
    )
    placed(old, today - timedelta(days=10))
    placed(new, today - timedelta(days=1))
    ids = lambda path, **q: [  # noqa: E731
        r["id"] for r in api(admin).get(f"{URL}/{path}", q).json()["results"]
    ]
    day = (today - timedelta(days=1)).isoformat()
    assert ids("payments", **{"from": day, "to": day}) == [new.pk]
    assert ids("payments", to=(today - timedelta(days=5)).isoformat()) == [old.pk]
    assert sorted(ids("payments")) == sorted([old.pk, new.pk])

    gone = make_order(shop, status="failed")
    placed(gone, today - timedelta(days=3))
    assert ids("returns", **{"from": day}) == []
    assert ids("returns", **{"from": (today - timedelta(days=3)).isoformat()}) == [
        gone.pk
    ]


def test_a_bad_date_says_how_to_write_it(api, admin, set_settings) -> None:
    response = api(admin).get(f"{URL}/payments", {"from": "yesterday"})
    assert response.status_code == 400
    assert response.json()["from"] == "A date like 2026-12-10." or "2026-12-10" in str(
        response.json()
    )
