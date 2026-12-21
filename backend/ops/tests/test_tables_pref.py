"""UI13-2: rows per page, per admin: a default, the sizes offered, per table."""

from __future__ import annotations

import pytest

from .conftest import make_user

URL = "/api/admin/preferences/tables"


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_defaults(api, admin) -> None:
    assert api(admin).get(URL).json() == {
        "default": 10,
        "sizes": [10, 25, 50, 100],
        "tables": {},
    }


def test_save_and_read_back(api, admin) -> None:
    client = api(admin)
    body = {"default": 20, "sizes": [5, 20, 50], "tables": {"orders": 50, "people": 5}}
    response = client.put(URL, body, format="json")
    assert response.status_code == 200
    assert client.get(URL).json() == body


@pytest.mark.parametrize(
    "body",
    [
        {"default": 7, "sizes": [10], "tables": {}},  # not an allowed size
        {"default": 25, "sizes": [10, 50], "tables": {}},  # default not offered
        {"default": 10, "sizes": [], "tables": {}},  # nothing offered
        {
            "default": 10,
            "sizes": [10],
            "tables": {"orders": 25},
        },  # table size not offered
        {"default": 10, "sizes": [10], "tables": {"Bad Key!": 10}},
    ],
)
def test_rejects_bad_values(api, admin, body) -> None:
    assert api(admin).put(URL, body, format="json").status_code == 400


def test_stale_saved_values_fall_back(api, admin) -> None:
    from accounts.models import AdminPreference

    AdminPreference.objects.create(
        user=admin,
        dashboard={
            "tables": {
                "default": 25,
                "sizes": [10, 999],
                "tables": {"orders": 50, "x": 10},
            }
        },
    )
    # 999 is dropped; the default 25 is no longer offered, so the smallest is used;
    # a table size that is not offered is dropped.
    assert api(admin).get(URL).json() == {
        "default": 10,
        "sizes": [10],
        "tables": {"x": 10},
    }


def test_admins_only(api, set_settings) -> None:
    assert api(make_user("customer")).get(URL).status_code == 403
