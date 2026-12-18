"""UI36-5: an admin with no saved dashboard gets their role's figures and
cash panel first. A saved dashboard always wins. The answer carries the
role's defaults, so "Reset to default" resets to them."""

from __future__ import annotations

import pytest

from ops.tests.test_admin_roles_ui31 import admin

URL = "/api/admin/preferences/dashboard"


@pytest.mark.parametrize("role", ["finance", "operations", "support", "onboarding"])
def test_role_defaults_when_nothing_is_saved(api, set_settings, role) -> None:
    from ops.preferences import ROLE_DEFAULTS

    reply = api(admin(role)).get(URL)
    assert reply.status_code == 200
    want = ROLE_DEFAULTS[role]
    assert reply.data["figures"] == want["figures"]
    assert reply.data["cash"] == want["cash"]
    assert reply.data["defaults"] == want


def test_finance_sees_money_first(set_settings) -> None:
    from ops.preferences import ROLE_DEFAULTS

    assert ROLE_DEFAULTS["finance"]["cash"][0] == "payments_to_check"
    assert "bills_overdue" in ROLE_DEFAULTS["finance"]["cash"]


def test_operations_sees_riders_first(set_settings) -> None:
    from ops.preferences import ROLE_DEFAULTS

    assert ROLE_DEFAULTS["operations"]["figures"][0] == "waiting_for_rider"


def test_full_and_viewer_keep_todays_default(api, set_settings) -> None:
    from ops.preferences import DEFAULT_CASH, DEFAULT_FIGURES

    for role in ("full", "viewer"):
        reply = api(admin(role)).get(URL)
        assert reply.data["figures"] == DEFAULT_FIGURES
        assert reply.data["cash"] == DEFAULT_CASH


def test_a_saved_dashboard_wins(api, set_settings) -> None:
    from ops.preferences import ROLE_DEFAULTS

    finance = admin("finance")
    client = api(finance)
    mine = {"figures": ["orders", "riders_online"], "cash": ["refunds_this_month"]}
    assert client.put(URL, mine, format="json").status_code == 200
    reply = client.get(URL)
    assert reply.data["figures"] == mine["figures"]
    assert reply.data["cash"] == mine["cash"]
    assert reply.data["defaults"] == ROLE_DEFAULTS["finance"]


def test_every_role_default_is_valid() -> None:
    from ops.preferences import CASH, FIGURES, LIMITS, ROLE_DEFAULTS

    for role, chosen in ROLE_DEFAULTS.items():
        assert set(chosen["figures"]) <= set(FIGURES), role
        assert set(chosen["cash"]) <= set(CASH), role
        assert LIMITS["figures"][0] <= len(chosen["figures"]) <= LIMITS["figures"][1]
        assert LIMITS["cash"][0] <= len(chosen["cash"]) <= LIMITS["cash"][1]
