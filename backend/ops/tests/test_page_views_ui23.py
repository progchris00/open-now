"""UI23-5: per-admin page views (Cash & payments, Monthly bills, Complaints,
Reviews, Reports). View-only choices; never rules or money logic."""

from __future__ import annotations

import pytest

from catalog.tests.factories import make_user

URL = "/api/admin/preferences/page-views"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_defaults(api, admin) -> None:
    data = api(admin).get(URL).json()
    assert data["money"] == {
        "tiles": ["cash", "payments", "returns", "carry", "today"],
        "list": "cash",
    }
    assert data["bills"]["status"] == "auto" and data["bills"]["month"] == "last_full"
    assert (
        data["complaints"]["order"] == "oldest"
        and data["complaints"]["show_blocks"] is True
    )
    assert data["reviews"]["list"] == "all"
    assert data["reports"] == {"section": "overview", "range": "7", "compare": True}


def test_save_one_page_per_admin(api, admin, set_settings) -> None:
    other = make_user("admin")
    client = api(admin)
    reply = client.put(
        f"{URL}/money", {"tiles": ["today", "cash"], "list": "payments"}, format="json"
    )
    assert reply.status_code == 200
    assert reply.json()["money"] == {"tiles": ["today", "cash"], "list": "payments"}
    assert client.get(URL).json()["money"]["list"] == "payments"
    assert (
        api(other).get(URL).json()["money"]["list"] == "cash"
    )  # someone else's view is untouched


def test_rules(api, admin) -> None:
    client = api(admin)
    assert (
        client.put(
            f"{URL}/money", {"tiles": ["cash"], "list": "cash"}, format="json"
        ).status_code
        == 400
    )
    assert (
        client.put(
            f"{URL}/money", {"tiles": ["cash", "cash"], "list": "cash"}, format="json"
        ).status_code
        == 400
    )
    assert (
        client.put(
            f"{URL}/money", {"tiles": ["cash", "nope"], "list": "cash"}, format="json"
        ).status_code
        == 400
    )
    assert (
        client.put(
            f"{URL}/reports",
            {"section": "sales", "range": "999", "compare": False},
            format="json",
        ).status_code
        == 400
    )
    assert client.put(f"{URL}/nope", {}, format="json").status_code == 404
    ok = client.put(
        f"{URL}/reports",
        {"section": "sales", "range": "30", "compare": False, "extra": 1},
        format="json",
    )
    assert ok.status_code == 200 and ok.json()["reports"] == {
        "section": "sales",
        "range": "30",
        "compare": False,
    }


def test_stale_saved_values_fall_back(api, admin) -> None:
    from accounts.models import AdminPreference

    AdminPreference.objects.create(
        user=admin,
        dashboard={
            "page_views": {
                "money": {"tiles": ["gone", "cash"], "list": "gone"},
                "bills": "broken",
            }
        },
    )
    data = api(admin).get(URL).json()
    assert data["money"] == {
        "tiles": ["cash", "payments", "returns", "carry", "today"],
        "list": "cash",
    }
    assert data["bills"]["status"] == "auto"


def test_admins_only(api, set_settings) -> None:
    assert api(make_user("customer")).get(URL).status_code == 403
