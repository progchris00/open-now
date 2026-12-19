"""A3: the admin decides where Openow works.

- An area has a center and a radius (km). Areas may not overlap, so a map
  point belongs to at most one area (catalog.areas.area_for_point).
- GET/POST /api/admin/areas, PATCH /api/admin/areas/{id} (admins only).
- Making the radius smaller (or moving the center) answers 409 shops_outside
  with the shops that would fall outside, unless confirm=true: then those
  shops are paused and audited.
- Deactivating an area with open orders answers 409 area_has_open_orders.
- GET /api/areas/locate?lat=&lng= finds the area of a point (customers).
- GET /api/areas/{id}/barangays lists the barangays inside an area.
"""

from __future__ import annotations

import pytest

from catalog.tests.factories import make_area, make_shop, make_user

AREAS = "/api/admin/areas"

# About 1 degree of longitude near Kalibo is 109 km.
KM = 1 / 109.3


@pytest.fixture
def admin(set_settings):
    # AD1 bounds the radius; these tests shrink an area to 0.5 km.
    set_settings(area_radius_min_km=0.5, area_radius_max_km=30)
    return make_user("admin")


@pytest.fixture
def lonely(set_settings):
    """An area far from every other (the seeded pilot is around 122.36 E)."""
    from django.contrib.gis.geos import Point

    return make_area(center=Point(125.0, 7.0, srid=4326), radius_km=5)


def test_area_for_point(lonely) -> None:
    from catalog.areas import area_for_point

    assert area_for_point(7.0, 125.0 + 4 * KM) == lonely
    assert area_for_point(7.0, 125.0 + 6 * KM) is None


def test_admin_lists_and_creates_areas(api, admin) -> None:
    reply = api(admin).post(
        AREAS,
        {
            "name": "Ibajay",
            "province": "Aklan",
            "lat": 6.0,
            "lng": 126.0,
            "radius_km": 8,
        },
        format="json",
    )
    assert reply.status_code == 201, reply.content
    body = reply.json()
    assert body["radius_km"] == "8.00"
    listed = api(admin).get(AREAS).json()
    assert any(row["name"] == "Ibajay" for row in listed)


def test_overlapping_areas_are_refused(api, admin, lonely) -> None:
    reply = api(admin).post(
        AREAS,
        {
            "name": "Next door",
            "province": "X",
            "lat": 7.0,
            "lng": 125.0 + 8 * KM,
            "radius_km": 5,
        },
        format="json",
    )
    assert reply.status_code == 400
    assert reply.json()["code"] == "areas_overlap"


def test_smaller_radius_lists_the_shops_outside_then_pauses_them(
    api, admin, lonely
) -> None:
    from audit.models import AuditLog

    shop = make_shop(lonely)  # about 1 km east of the center
    url = f"{AREAS}/{lonely.pk}"

    first = api(admin).patch(url, {"radius_km": 0.5}, format="json")
    assert first.status_code == 409
    assert first.json()["code"] == "shops_outside"
    assert [row["id"] for row in first.json()["shops"]] == [shop.pk]
    shop.refresh_from_db()
    assert shop.status == "approved"

    second = api(admin).patch(url, {"radius_km": 0.5, "confirm": True}, format="json")
    assert second.status_code == 200, second.content
    shop.refresh_from_db()
    assert shop.status == "paused"
    assert AuditLog.objects.filter(what="area.updated").exists()


def test_deactivating_with_open_orders_is_refused(api, admin, lonely) -> None:
    from .test_ops import make_order

    make_order(make_shop(lonely), status="accepted")
    reply = api(admin).patch(f"{AREAS}/{lonely.pk}", {"active": False}, format="json")
    assert reply.status_code == 409
    assert reply.json()["code"] == "area_has_open_orders"


def test_admins_only(api, set_settings, lonely) -> None:
    merchant = make_user("merchant")
    assert api(merchant).get(AREAS).status_code == 403
    assert (
        api(merchant).patch(f"{AREAS}/{lonely.pk}", {}, format="json").status_code
        == 403
    )


def test_customers_find_their_area(api, lonely) -> None:
    found = api().get("/api/areas/locate", {"lat": 7.0, "lng": 125.0 + KM})
    assert found.status_code == 200
    assert found.json()["id"] == lonely.pk
    assert api().get("/api/areas/locate", {"lat": 0, "lng": 0}).status_code == 404


def test_barangays_of_an_area(api, lonely) -> None:
    from pricing.models import Barangay

    Barangay.objects.create(
        name="Inside", center_lat=7.0, center_lng=125.0 + KM, area=lonely
    )
    names = [
        row["name"] for row in api().get(f"/api/areas/{lonely.pk}/barangays").json()
    ]
    assert names == ["Inside"]
