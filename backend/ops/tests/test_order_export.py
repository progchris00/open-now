"""UI13-4: export the Orders list as CSV, XLSX or PDF, as filtered on screen."""

from __future__ import annotations

import csv
import io

import pytest
from django.core.cache import cache

from .conftest import make_shop, make_user
from .test_ops import make_order

URL = "/api/admin/orders/export"


@pytest.fixture
def admin(set_settings):
    cache.clear()
    return make_user("admin")


def rows_of(response) -> list[list[str]]:
    body = b"".join(response.streaming_content).decode("utf-8-sig")
    return list(csv.reader(io.StringIO(body)))


def test_csv_matches_the_filters_and_columns(api, admin, area, food) -> None:
    kape = make_shop(area, food, name="Kape")
    other = make_shop(area, food, name="Other")
    one = make_order(kape, status="delivered", customer_name="Ana")
    make_order(other, status="delivered")
    make_order(kape, status="cancelled")
    response = api(admin).get(
        URL, {"file": "csv", "shop": kape.pk, "status": "delivered"}
    )
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/csv")
    assert "openow-orders-" in response["Content-Disposition"]
    rows = rows_of(response)
    # The admin's default columns, by name.
    assert rows[0] == [
        "Order",
        "Placed",
        "Shop",
        "Location",
        "Customer",
        "Status",
        "Total",
    ]
    assert len(rows) == 2 and rows[1][0] == str(one.pk) and rows[1][2] == "Kape"
    assert rows[1][5] == "Delivered" and rows[1][6] == "145.00"


def test_uses_the_admins_columns_and_names(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    make_order(shop)
    client = api(admin)
    client.put(
        "/api/admin/preferences/orders-table",
        {
            "columns": [
                {"key": "id"},
                {"key": "status", "label": "State"},
                {"key": "items"},
            ]
        },
        format="json",
    )
    rows = rows_of(client.get(URL, {"file": "csv", "shop": shop.pk}))
    assert rows[0] == ["Order", "State", "Items"]


def test_formula_cells_are_escaped(api, admin, area, food) -> None:
    shop = make_shop(area, food, name="=HYPERLINK(1)")
    make_order(shop, customer_name="+cmd")
    rows = rows_of(api(admin).get(URL, {"file": "csv", "shop": shop.pk}))
    assert rows[1][2] == "'=HYPERLINK(1)"
    assert rows[1][4].startswith("'+cmd")


def test_xlsx_has_header_lines_and_typed_cells(api, admin, area, food) -> None:
    from openpyxl import load_workbook

    shop = make_shop(area, food, name="Kape")
    make_order(shop, status="delivered")
    response = api(admin).get(
        URL, {"file": "xlsx", "shop": shop.pk, "status": "delivered"}
    )
    assert response.status_code == 200
    sheet = load_workbook(io.BytesIO(response.content)).active
    values = [[c.value for c in row] for row in sheet.iter_rows()]
    assert values[0][0] == "Open Now orders"
    assert any("Status: Delivered" in str(v[0]) for v in values[:4])
    header = next(i for i, v in enumerate(values) if v[0] == "Order")
    first = values[header + 1]
    assert isinstance(first[0], int)
    assert float(first[6]) == 145.0
    assert sheet.freeze_panes == f"A{header + 2}"


def test_pdf(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    make_order(shop)
    response = api(admin).get(URL, {"file": "pdf", "shop": shop.pk})
    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")


def test_caps_rows_and_says_so(api, admin, area, food, monkeypatch) -> None:
    from ops import order_export

    monkeypatch.setitem(order_export.CAPS, "csv", 2)
    shop = make_shop(area, food)
    for _ in range(3):
        make_order(shop)
    response = api(admin).get(URL, {"file": "csv", "shop": shop.pk})
    assert len(rows_of(response)) == 3  # header + 2
    assert response["X-Export-Truncated"] == "3"


def test_bad_format_and_bad_filters(api, admin) -> None:
    client = api(admin)
    assert client.get(URL, {"file": "doc"}).status_code == 400
    assert client.get(URL, {"file": "csv", "status": "nope"}).status_code == 400


def test_audit_entry_and_rate_limit(api, admin, area, food, monkeypatch) -> None:
    from audit.models import AuditLog
    from ops import order_export

    monkeypatch.setattr(order_export, "PER_HOUR", 2)
    shop = make_shop(area, food)
    make_order(shop)
    client = api(admin)
    assert client.get(URL, {"file": "csv", "shop": shop.pk}).status_code == 200
    entry = AuditLog.objects.filter(what="orders.exported").first()
    assert entry and entry.who == admin
    assert entry.after["format"] == "csv" and entry.after["rows"] == 1
    assert entry.after["filters"]["shop"] == str(shop.pk)
    assert client.get(URL, {"file": "csv"}).status_code == 200
    assert client.get(URL, {"file": "csv"}).status_code == 429


def test_admins_only(api, set_settings) -> None:
    assert api(make_user("customer")).get(URL, {"file": "csv"}).status_code == 403
