"""UI5-2: the admin page sends the whole form back on every edit."""

from __future__ import annotations

import pytest

from catalog.tests.factories import make_area, make_user


@pytest.fixture
def admin(set_settings):
    set_settings(area_radius_min_km=0.5, area_radius_max_km=30)
    return make_user("admin")


def test_edit_name_with_the_full_form_body(api, admin) -> None:
    from django.contrib.gis.geos import Point

    area = make_area(center=Point(125.0, 7.0, srid=4326), radius_km=5)
    client = api(admin)
    row = next(a for a in client.get("/api/admin/areas").json() if a["id"] == area.pk)
    body = {
        "name": row["name"] + " Town",
        "province": row["province"],
        "lat": row["lat"],
        "lng": row["lng"],
        "radius_km": float(row["radius_km"]),
        "barangays": row["barangays"] + ["Poblacion"],
        "delivery_base_fee": None,
        "delivery_per_km": None,
        "delivery_min_fee": None,
        "confirm": False,
    }
    reply = client.patch(f"/api/admin/areas/{area.pk}", body, format="json")
    assert reply.status_code == 200, reply.content
    again = client.patch(f"/api/admin/areas/{area.pk}", body, format="json")
    assert again.status_code == 200, again.content
