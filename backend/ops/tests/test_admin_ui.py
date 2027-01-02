"""UI2: what the final admin UI needs from the server.

- GET /api/admin/counts: waiting counts for the sidebar badges and the
  dashboard's "Needs you" tiles: approvals (shops + riders), orders without
  a rider, open complaints, online payments needing an admin, overdue bills.
- GET /api/admin/reviews?hidden=0|1&page=: every review with the shop and
  the customer's short name, 50 a page; hidden ones with their reason.
- Admins only.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from catalog.tests.factories import make_shop, make_user
from ops.tests.test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def counts(api, admin):
    return api(admin).get("/api/admin/counts").json()


def test_counts_change_with_the_work(api, admin) -> None:
    from billing.models import MonthlyBill

    before = counts(api, admin)
    make_shop(status="pending")
    shop = make_shop()
    make_order(shop, status="ready", needs_dispatch=True)
    make_order(shop, status="new", payment_method="online", payment_status="disputed")
    MonthlyBill.objects.create(
        shop=shop,
        month=date(2026, 1, 1),
        subscription=Decimal("299"),
        delivered_orders=0,
        fees=Decimal("0"),
        total=Decimal("299"),
        due_date=timezone.localdate() - timedelta(days=1),
    )
    after = counts(api, admin)
    assert after["approvals"] == before["approvals"] + 1
    # UI27-1: shops and riders apart, for a specific "Needs you".
    assert after["shops_pending"] == before["shops_pending"] + 1
    assert after["riders_pending"] == before["riders_pending"]
    assert after["approvals"] == after["shops_pending"] + after["riders_pending"]
    assert after["needs_rider"] == before["needs_rider"] + 1
    assert after["payments"] == before["payments"] + 1
    assert after["bills_overdue"] == before["bills_overdue"] + 1
    assert "complaints" in after


def test_reviews_list_and_hidden_filter(api, admin) -> None:
    from reviews.models import Review
    from reviews.tests.test_reviews import make_order as delivered

    shop = make_shop(name="Lola's Kitchen")
    buyer = make_user("customer")
    buyer.account.name = "Ana Cruz"
    buyer.account.save(update_fields=["name"])
    shown = Review.objects.create(
        order=delivered(shop, buyer), shop_rating=5, comment="Masarap"
    )
    Review.objects.create(
        order=delivered(shop, make_user("customer")),
        shop_rating=1,
        comment="Spam",
        hidden=True,
        hidden_reason="Abuse",
    )
    rows = api(admin).get("/api/admin/reviews", {"hidden": 0}).json()["results"]
    row = next(r for r in rows if r["id"] == shown.pk)
    assert (row["shop_name"], row["name"], row["shop_rating"], row["comment"]) == (
        "Lola's Kitchen",
        "Ana C.",
        5,
        "Masarap",
    )
    assert all(not r["hidden"] for r in rows)
    hidden = api(admin).get("/api/admin/reviews", {"hidden": 1}).json()["results"]
    assert hidden and all(r["hidden"] for r in hidden)
    assert any(r["hidden_reason"] == "Abuse" for r in hidden)


def test_admins_only(api, set_settings) -> None:
    merchant = make_user("merchant")
    assert api(merchant).get("/api/admin/counts").status_code == 403
    assert api(merchant).get("/api/admin/reviews").status_code == 403
