"""UI21-1: areas grouped by PH region (Areas page cards, all regions, one region)."""

from __future__ import annotations

import pytest
from django.contrib.gis.geos import Point

from .conftest import make_shop, make_user


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def add_area(name: str, province: str | None, lng: float, paused: bool = False):
    from catalog.models import Area
    from places.models import Province

    place = Province.objects.get(name=province) if province else None
    return Area.objects.create(
        name=name,
        province=province or "Somewhere",
        province_place=place,
        center=Point(lng, 14.0, srid=4326),
        radius_km=1,
        paused=paused,
    )


def test_regions_list(api, admin, area, food) -> None:
    pakil = add_area("Pakil UI21", "Laguna", 121.4)
    add_area("Paete UI21", "Laguna", 121.5, paused=True)
    add_area("Old UI21", None, 125.0)
    make_shop(pakil, food)
    rows = api(admin).get("/api/admin/area-regions").json()
    by_code = {r["code"]: r for r in rows}
    calabarzon = by_code["040000000"]
    assert calabarzon["name"] == "CALABARZON"
    assert calabarzon["area_count"] >= 2 and calabarzon["paused"] >= 1
    assert calabarzon["shops"] >= 1
    assert "Laguna" in calabarzon["provinces"]
    names = [a["name"] for a in calabarzon["preview"]]
    assert "Pakil UI21" in names and len(names) <= 5
    # All 17 regions are listed, busiest first; areas with no PSGC province
    # are under "No region yet" (code "none"), never dropped.
    assert len([r for r in rows if r["code"] != "none"]) == 17
    counts = [r["area_count"] for r in rows if r["code"] != "none"]
    assert counts == sorted(counts, reverse=True)
    assert any(a["name"] == "Old UI21" for a in by_code["none"]["preview"])


def test_one_region(api, admin, food, set_settings) -> None:
    pakil = add_area("Pakil UI21", "Laguna", 121.4)
    make_shop(pakil, food)
    client = api(admin)
    data = client.get("/api/admin/area-regions/040000000").json()
    assert data["name"] == "CALABARZON"
    row = next(a for a in data["areas"] if a["name"] == "Pakil UI21")
    assert (
        row["province"] == "Laguna" and row["shops"] == 1 and row["status"] == "active"
    )
    assert client.get("/api/admin/area-regions/999999999").status_code == 404
    assert client.get("/api/admin/area-regions/none").status_code == 200


def test_admins_only(api, set_settings) -> None:
    assert api(make_user("customer")).get("/api/admin/area-regions").status_code == 403


def test_query_count(api, admin, area, food) -> None:
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    for i in range(6):
        add_area(f"Q{i} UI21", "Laguna", 121.0 + i / 10)
    client = api(admin)
    for url in ("/api/admin/area-regions", "/api/admin/area-regions/040000000"):
        with CaptureQueriesContext(connection) as queries:
            assert client.get(url).status_code == 200
        assert len(queries) <= 12, url  # no per-area queries
