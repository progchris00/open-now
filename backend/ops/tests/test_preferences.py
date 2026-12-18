"""UI7-6: each admin picks the dashboard's figures and cash panel."""

from __future__ import annotations

from decimal import Decimal

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order

URL = "/api/admin/preferences/dashboard"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_defaults_then_save_per_admin(api, admin) -> None:
    from ops.preferences import DEFAULT_CASH, DEFAULT_FIGURES

    client = api(admin)
    # UI36-5: the reply also carries this admin's role defaults.
    first = client.get(URL).json()
    first.pop("defaults")
    assert first == {"figures": DEFAULT_FIGURES, "cash": DEFAULT_CASH}
    chosen = {
        "figures": ["sales", "orders", "riders_online"],
        "cash": ["bills_overdue"],
    }
    assert client.put(URL, chosen, format="json").status_code == 200
    again = client.get(URL).json()
    again.pop("defaults")
    assert again == chosen
    # Another admin still sees the defaults.
    other = api(make_user("admin")).get(URL).json()
    assert other["figures"] == DEFAULT_FIGURES


@pytest.mark.parametrize(
    "body",
    [
        {"figures": ["orders"], "cash": ["bills_due"]},
        {
            "figures": [
                "orders",
                "sales",
                "open_orders",
                "riders_online",
                "new_customers",
                "repeat_rate",
                "avg_order_value",
            ],
            "cash": ["bills_due"],
        },
        {"figures": ["orders", "sales"], "cash": []},
        {"figures": ["orders", "nope"], "cash": ["bills_due"]},
        {"figures": ["orders", "orders"], "cash": ["bills_due"]},
    ],
)
def test_bounds_and_known_keys_are_enforced(api, admin, body) -> None:
    assert api(admin).put(URL, body, format="json").status_code == 400


def test_stale_keys_are_dropped_and_defaults_fill_in(api, admin) -> None:
    from accounts.models import AdminPreference
    from ops.preferences import DEFAULT_CASH

    AdminPreference.objects.create(
        user=admin, dashboard={"figures": ["orders", "gone", "sales"], "cash": ["gone"]}
    )
    body = api(admin).get(URL).json()
    body.pop("defaults", None)
    assert body == {"figures": ["orders", "sales"], "cash": DEFAULT_CASH}


def test_admin_only(api) -> None:
    assert api(make_user("customer")).get(URL).status_code == 403


def test_stats_carry_the_extra_figures(api, admin, area, food) -> None:
    shop = make_shop(area, food, name="Kape")
    make_order(shop, status="delivered")
    make_order(shop)
    body = api(admin).get("/api/admin/stats").json()
    for key in (
        "avg_order_value",
        "open_orders",
        "waiting_for_rider",
        "new_customers",
        "repeat_rate",
        "bills_overdue",
        "bills_overdue_count",
        "payments_to_check",
        "refunds_this_month",
    ):
        assert key in body, key
    assert body["open_orders"] >= 1
    assert Decimal(body["avg_order_value"]) > 0
    assert body["new_customers"] >= 1
