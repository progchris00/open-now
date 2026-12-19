"""UI8-5: admins build their own figures from allow-listed pieces."""

from __future__ import annotations

from decimal import Decimal

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order

URL = "/api/admin/figures"


@pytest.fixture
def admin(set_settings):
    from django.core.cache import cache

    cache.clear()
    return make_user("admin")


def spec(**extra):
    return {
        "name": "Kalibo sales today",
        "panel": "figures",
        "measure": "sales",
        "filters": {},
        "period": "today",
        "compare": "last_week",
        **extra,
    }


def test_create_list_edit_delete_own_only(api, admin) -> None:
    client = api(admin)
    made = client.post(URL, spec(), format="json")
    assert made.status_code == 201, made.content
    fid = made.json()["id"]
    assert [f["id"] for f in client.get(URL).json()] == [fid]
    assert (
        client.patch(f"{URL}/{fid}", {"name": "Sales"}, format="json").json()["name"]
        == "Sales"
    )
    other = api(make_user("admin"))
    assert other.get(URL).json() == []
    assert other.delete(f"{URL}/{fid}").status_code == 404
    assert client.delete(f"{URL}/{fid}").status_code == 204


@pytest.mark.parametrize(
    "bad",
    [
        {"measure": "drop table"},
        {"period": "forever"},
        {"filters": {"owner": 1}},
        {"filters": {"payment_method": "crypto"}},
        {"panel": "cash", "measure": "orders"},
        {"name": "x"},
    ],
)
def test_only_allow_listed_pieces(api, admin, bad) -> None:
    assert api(admin).post(URL, spec(**bad), format="json").status_code == 400


def test_at_most_twelve(api, admin) -> None:
    client = api(admin)
    for i in range(12):
        assert (
            client.post(URL, spec(name=f"Figure {i}"), format="json").status_code == 201
        )
    assert client.post(URL, spec(name="One more"), format="json").status_code == 400


def test_values_follow_filters(api, admin, area, food) -> None:
    from catalog.tests.factories import make_area

    other_area = make_area(name="Elsewhere")
    here = make_shop(area, food, name="Here")
    there = make_shop(other_area, food, name="There")
    make_order(here, status="delivered")
    make_order(here, status="delivered")
    make_order(there, status="delivered")
    client = api(admin)
    fid = client.post(URL, spec(filters={"area": [area.pk]}), format="json").json()[
        "id"
    ]
    count = client.post(
        URL, spec(name="All orders", measure="orders", filters={}), format="json"
    ).json()["id"]

    values = {v["id"]: v for v in client.get(f"{URL}/values").json()}
    assert Decimal(values[fid]["value"]) == Decimal("290.00")
    assert values[fid]["kind"] == "money"
    assert values[count]["value"] >= 3
    assert "previous" in values[fid]


def test_preview_without_saving(api, admin, area, food) -> None:
    make_order(make_shop(area, food), status="delivered")
    reply = api(admin).post(f"{URL}/preview", spec(measure="orders"), format="json")
    assert reply.status_code == 200 and reply.json()["value"] >= 1
    assert api(admin).get(URL).json() == []


def test_chosen_custom_figures_are_kept_and_dropped_when_deleted(api, admin) -> None:
    client = api(admin)
    fid = client.post(URL, spec(), format="json").json()["id"]
    pref = "/api/admin/preferences/dashboard"
    body = {"figures": ["orders", f"custom:{fid}"], "cash": ["bills_due"]}
    assert client.put(pref, body, format="json").status_code == 200
    assert client.get(pref).json()["figures"] == ["orders", f"custom:{fid}"]
    client.delete(f"{URL}/{fid}")
    assert client.get(pref).json()["figures"][0] == "orders"
    assert f"custom:{fid}" not in client.get(pref).json()["figures"]
    stranger = api(make_user("admin"))
    assert stranger.put(pref, body, format="json").status_code == 400
