"""UI15-8: an area covers PSGC places; each area's figures."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user
from .test_ops import make_order


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_area_saves_the_places_it_covers(api, admin, area) -> None:
    from places.models import City

    kalibo = City.objects.get(name="Kalibo")
    numancia = City.objects.get(name="Numancia")
    client = api(admin)
    response = client.patch(
        f"/api/admin/areas/{area.pk}",
        {"province_code": kalibo.province_id, "city_codes": [kalibo.pk, numancia.pk]},
        format="json",
    )
    assert response.status_code == 200, response.json()
    data = response.json()
    assert data["province_code"] == kalibo.province_id and data["province"] == "Aklan"
    assert sorted(data["city_codes"]) == sorted([kalibo.pk, numancia.pk])
    bad = client.patch(
        f"/api/admin/areas/{area.pk}",
        {
            "province_code": kalibo.province_id,
            "city_codes": ["137401000"],
        },  # not in Aklan
        format="json",
    )
    assert bad.status_code == 400


def test_area_figures(api, admin, area, food) -> None:
    from catalog.models import Area
    from places.models import City
    from riders.models import Rider

    area.cities.add(City.objects.get(name="Kalibo"))
    shop = make_shop(area, food)
    make_order(shop, status="delivered")
    Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", online=True
    )
    rows = {r["id"]: r for r in api(admin).get("/api/admin/areas/stats").json()}
    row = rows[area.pk]
    assert row["shops"] == 1 and row["shops_open_today"] == 1
    assert row["riders"] == 1 and row["riders_online"] == 1
    assert row["barangays"] == 16  # Kalibo's PSGC barangays
    assert row["customers"] == 1
    assert row["orders_week"] >= 1 and len(row["orders_7d"]) == 7
    assert set(rows) >= {a.pk for a in Area.objects.all()}


def test_areas_carry_their_region(api, admin, area) -> None:
    """UI16-2: the Areas list groups by region, then province."""
    from places.models import Province

    aklan = Province.objects.get(name="Aklan")
    area.province_place = aklan
    area.save(update_fields=["province_place"])
    row = next(
        r for r in api(admin).get("/api/admin/areas").json() if r["id"] == area.pk
    )
    assert row["region_code"] == aklan.region_id
    assert row["region_name"] == aklan.region.name


def test_map_pins_for_shops_and_online_riders(api, admin, area, food) -> None:
    """UI16-3: shops at their pins (photo or none, open state) and riders online."""
    from django.contrib.gis.geos import Point

    from riders.models import Rider

    shop = make_shop(area, food, name="Kape")
    rider = Rider.objects.create(
        user=make_user("rider"),
        area=area,
        status="approved",
        online=True,
        location=Point(122.36, 11.7, srid=4326),
    )
    data = api(admin).get("/api/admin/areas/pins", {"area": area.pk}).json()
    pin = next(p for p in data["shops"] if p["id"] == shop.pk)
    assert pin["name"] == "Kape" and pin["photo"] is None
    assert pin["state"] == "silent" and pin["lat"] and pin["lng"]
    assert any(r["id"] == rider.pk for r in data["riders"])
    everywhere = api(admin).get("/api/admin/areas/pins").json()
    assert any(p["id"] == shop.pk for p in everywhere["shops"])
