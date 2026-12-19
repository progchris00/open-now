"""UI23-1: complaints summary, shop names and resolve time."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.utils import timezone

from .conftest import make_shop, make_user
from .test_support import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def complaint(order, type_="late", age_hours=0):
    from support.models import Complaint

    c = Complaint.objects.create(order=order, type=type_, details="late again")
    if age_hours:
        Complaint.objects.filter(pk=c.pk).update(
            created_at=timezone.now() - timedelta(hours=age_hours)
        )
    return c


def test_list_has_shop_and_reporter(api, admin, area, food) -> None:
    shop = make_shop(area, food, name="Kape UI23")
    c = complaint(make_order(shop, make_user("customer")))
    row = next(
        r for r in api(admin).get("/api/admin/complaints").json() if r["id"] == c.pk
    )
    assert row["shop_name"] == "Kape UI23" and row["shop_id"] == shop.pk
    assert "reporter_mobile" in row and row["resolved_at"] is None


def test_summary_counts(api, admin, area, food) -> None:
    from support.services import resolve

    shop = make_shop(area, food)
    customer = make_user("customer")
    complaint(make_order(shop, customer), "late", age_hours=30)
    complaint(make_order(shop, customer), "wrong_item")
    done = complaint(make_order(shop, customer), "rider", age_hours=5)
    resolve(done, "Refunded the fee.", by=admin)
    done.refresh_from_db()
    assert done.resolved_at is not None

    data = api(admin).get("/api/admin/complaints/summary").json()
    assert data["open"] == 2 and data["older_than_day"] == 1
    assert data["resolved_week"] == 1 and data["resolved"] == 1 and data["all"] == 3
    assert data["by_type"]["late"] == 1 and data["by_type"]["wrong_item"] == 1
    assert data["avg_resolve_hours"] is not None and data["avg_resolve_hours"] >= 4.9
    assert data["blocked"] == 0


def test_summary_admins_only(api, set_settings) -> None:
    assert (
        api(make_user("customer")).get("/api/admin/complaints/summary").status_code
        == 403
    )
