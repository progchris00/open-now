"""UI11-5: each admin chooses the orders table's columns (order, names)."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order

URL = "/api/admin/preferences/orders-table"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_defaults_then_save_reorder_rename_add(api, admin) -> None:
    client = api(admin)
    default = client.get(URL).json()["columns"]
    assert [c["key"] for c in default] == [
        "id",
        "placed",
        "shop",
        "location",
        "customer",
        "status",
        "total",
    ]
    body = {
        "columns": [
            {"key": "id"},
            {"key": "status", "label": "State of order"},
            {"key": "customer"},
            {"key": "rider"},
            {"key": "items"},
        ]
    }
    assert client.put(URL, body, format="json").status_code == 200
    saved = client.get(URL).json()["columns"]
    assert [c["key"] for c in saved] == ["id", "status", "customer", "rider", "items"]
    assert saved[1]["label"] == "State of order"


@pytest.mark.parametrize(
    "columns",
    [
        [{"key": "status"}, {"key": "id"}],  # Order # must be first
        [{"key": "id"}, {"key": "shop"}],  # Status can't be hidden
        [{"key": "id"}, {"key": "status"}, {"key": "password"}],  # not allowed
        [{"key": "id"}, {"key": "status"}, {"key": "shop"}, {"key": "shop"}],
        [{"key": "id"}, {"key": "status", "label": "x"}],  # label 2-24
    ],
)
def test_rules(api, admin, columns) -> None:
    assert api(admin).put(URL, {"columns": columns}, format="json").status_code == 400


def test_browse_rows_carry_the_extra_fields(api, admin, area, food) -> None:
    order = make_order(make_shop(area, food), status="delivered")
    row = next(
        r
        for r in api(admin).get("/api/admin/orders/browse").json()["results"]
        if r["id"] == order.pk
    )
    for key in ("rider_name", "items_count", "senior_pwd", "delivered_at"):
        assert key in row
