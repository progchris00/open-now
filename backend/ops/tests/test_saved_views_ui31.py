"""UI31-6: each admin's saved views on Shops, Riders and Complaints."""

from __future__ import annotations

import pytest

from catalog.tests.factories import make_user

URL = "/api/admin/preferences/saved-views"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_empty_then_save_and_read_back(api, admin) -> None:
    client = api(admin)
    assert client.get(f"{URL}/shops").json() == []
    views = [{"name": "Paused in Kalibo", "query": "status=paused&area=1"}]
    reply = client.put(f"{URL}/shops", views, format="json")
    assert reply.status_code == 200
    assert reply.json() == views
    assert client.get(f"{URL}/shops").json() == views
    assert api(make_user("admin")).get(f"{URL}/shops").json() == []


def test_unknown_keys_and_open_are_dropped(api, admin) -> None:
    reply = api(admin).put(
        f"{URL}/riders",
        [{"name": "x", "query": "show=online&open=rider-3&next=https://evil.test"}],
        format="json",
    )
    assert reply.json() == [{"name": "x", "query": "show=online"}]


def test_limits(api, admin) -> None:
    client = api(admin)
    eleven = [{"name": f"v{i}", "query": ""} for i in range(11)]
    assert client.put(f"{URL}/shops", eleven, format="json").status_code == 400
    assert (
        client.put(
            f"{URL}/shops", [{"name": "", "query": ""}], format="json"
        ).status_code
        == 400
    )
    assert (
        client.put(
            f"{URL}/shops", [{"name": "x" * 41, "query": ""}], format="json"
        ).status_code
        == 400
    )
    twice = [{"name": "Same", "query": ""}, {"name": "same", "query": "status=open"}]
    assert client.put(f"{URL}/shops", twice, format="json").status_code == 400
    assert client.get(f"{URL}/nope").status_code == 404


def test_admin_only(api, set_settings) -> None:
    assert api(make_user("customer")).get(f"{URL}/shops").status_code == 403
