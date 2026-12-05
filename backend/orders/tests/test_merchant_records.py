"""The merchant's Records page (M5).

GET /api/merchant/records?from=&to=&status=&page= (own shop only):
- the shop's orders placed in the date range (Manila days, both ends
  included; default the last 7 days), optionally one status, newest first,
  50 per page;
- totals over the whole filtered list: orders, items sold and sales (from
  delivered orders only), cash received from riders, refunds and return fees
  paid back;
- one row per day with the same numbers;
- the shop's cash ledger in the range (read-only cash records where the shop
  pays or is paid).
GET /api/merchant/records.csv takes the same filters and returns every
matching order as CSV.
"""

from __future__ import annotations

import csv
import io
from datetime import timedelta
from decimal import Decimal

from django.utils import timezone

URL = "/api/merchant/records"


def delivered(place, merchant):
    from orders.models import Order

    order, _ = place()
    Order.objects.filter(pk=order.pk).update(status=Order.Status.DELIVERED)
    return order


def paid(order, amount="535.00"):
    from cash.models import CashRecord
    from cash.services import record_cash

    return record_cash(
        order=order,
        type=CashRecord.Type.SHOP_PAYOUT,
        amount=Decimal(amount),
        from_party=CashRecord.Party.RIDER,
        to_party=CashRecord.Party.SHOP,
        created_by=None,
    )


def test_orders_totals_and_ledger(api, merchant, place) -> None:
    from orders.models import Order

    first = delivered(place, merchant)
    delivered(place, merchant)
    rejected, _ = place()
    Order.objects.filter(pk=rejected.pk).update(status=Order.Status.REJECTED)
    paid(first)

    body = api(merchant).get(URL).json()

    assert body["count"] == 3
    assert [row["id"] for row in body["orders"]][-1] == first.pk
    totals = body["totals"]
    assert totals["orders"] == 3
    assert totals["delivered"] == 2
    assert totals["items_sold"] == 8  # 1 adobo + 3 rice, twice
    assert totals["sales"] == "1070.00"
    assert totals["cash_received"] == "535.00"
    assert body["cash"][0]["type"] == "shop_payout"
    assert body["cash"][0]["order"] == first.pk
    today = timezone.localdate()
    assert body["days"][0]["date"] == str(today)
    assert body["days"][0]["orders"] == 3


def test_status_and_date_filters(api, merchant, place) -> None:
    from orders.models import Order

    delivered(place, merchant)
    old, _ = place()
    Order.objects.filter(pk=old.pk).update(
        status=Order.Status.CANCELLED, created_at=timezone.now() - timedelta(days=30)
    )

    only_delivered = api(merchant).get(URL, {"status": "delivered"}).json()
    assert only_delivered["count"] == 1

    month_ago = (timezone.localdate() - timedelta(days=31)).isoformat()
    week_ago = (timezone.localdate() - timedelta(days=20)).isoformat()
    older = api(merchant).get(URL, {"from": month_ago, "to": week_ago}).json()
    assert [row["id"] for row in older["orders"]] == [old.pk]


def test_bad_filters_are_400(api, merchant) -> None:
    assert api(merchant).get(URL, {"status": "eaten"}).status_code == 400
    assert (
        api(merchant).get(URL, {"from": "2026-12-10", "to": "2026-12-01"}).status_code
        == 400
    )
    assert (
        api(merchant).get(URL, {"from": "2025-01-01", "to": "2026-12-01"}).status_code
        == 400
    )


def test_own_shop_only(api, merchant, other_merchant, place) -> None:
    delivered(place, merchant)

    assert api(other_merchant).get(URL).json()["count"] == 0
    from catalog.tests.factories import make_user

    assert api(make_user("customer")).get(URL).status_code == 403


def test_pages_of_50(api, merchant, place) -> None:
    from orders.models import Order

    order, _ = place()
    copied = [
        f.name
        for f in Order._meta.concrete_fields
        if f.name not in ("id", "idempotency_key", "status")
    ]
    Order.objects.bulk_create(
        Order(
            **{name: getattr(order, name) for name in copied},
            idempotency_key=f"copy-{n}",
            status=Order.Status.DELIVERED,
        )
        for n in range(55)
    )

    first = api(merchant).get(URL).json()
    second = api(merchant).get(URL, {"page": 2}).json()

    assert first["count"] == 56 and first["pages"] == 2
    assert len(first["orders"]) == 50 and len(second["orders"]) == 6


def test_csv_download(api, merchant, place) -> None:
    order = delivered(place, merchant)

    reply = api(merchant).get(f"{URL}.csv", {"status": "delivered"})

    assert reply.status_code == 200
    assert reply["Content-Type"].startswith("text/csv")
    assert "attachment" in reply["Content-Disposition"]
    rows = list(csv.reader(io.StringIO(reply.content.decode())))
    assert rows[0][:3] == ["Order", "Placed", "Status"]
    assert rows[1][0] == str(order.pk)
    assert rows[1][2] == "Delivered"
