"""AD1: areas on a map.

- Radius within area_radius_min_km .. area_radius_max_km (400 otherwise).
- GET /api/admin/areas/{id}/preview?lat=&lng=&radius_km= tells how many
  shops would be outside and how many riders work there, before saving.
- DELETE /api/admin/areas/{id}: only an unused area (no shops, riders or
  orders), with confirm "DELETE"; audited. Otherwise 409 area_in_use.
"""

from __future__ import annotations

import pytest

from catalog.tests.factories import make_area, make_shop, make_user
from ops.tests.test_areas import KM

AREAS = "/api/admin/areas"


@pytest.fixture
def admin(set_settings):
    set_settings(area_radius_min_km=1, area_radius_max_km=30)
    return make_user("admin")


@pytest.fixture
def lonely(set_settings):
    from django.contrib.gis.geos import Point

    return make_area(center=Point(125.0, 7.0, srid=4326), radius_km=5)


def test_radius_bounds(api, admin, lonely) -> None:
    url = f"{AREAS}/{lonely.pk}"
    assert api(admin).patch(url, {"radius_km": "0.5"}, format="json").status_code == 400
    assert api(admin).patch(url, {"radius_km": "31"}, format="json").status_code == 400
    assert api(admin).patch(url, {"radius_km": "6"}, format="json").status_code == 200


def test_preview_counts_shops_outside(api, admin, lonely) -> None:
    from django.contrib.gis.geos import Point

    from catalog.models import Shop

    shop = make_shop(lonely)
    Shop.objects.filter(pk=shop.pk).update(
        location=Point(125.0 + 4 * KM, 7.0, srid=4326)
    )
    url = f"{AREAS}/{lonely.pk}/preview"
    data = api(admin).get(url, {"lat": 7.0, "lng": 125.0, "radius_km": 2}).json()
    assert data["shops_outside"] == 1
    assert data["riders"] == 0
    same = api(admin).get(url, {"lat": 7.0, "lng": 125.0, "radius_km": 5}).json()
    assert same["shops_outside"] == 0


def test_delete_only_unused(api, admin, lonely) -> None:
    from audit.models import AuditLog
    from catalog.models import Area

    url = f"{AREAS}/{lonely.pk}"
    make_shop(lonely)
    assert (
        api(admin).delete(url, {"confirm": "DELETE"}, format="json").status_code == 409
    )
    from django.contrib.gis.geos import Point

    empty = make_area(center=Point(127.0, 5.0, srid=4326), radius_km=3)
    url = f"{AREAS}/{empty.pk}"
    assert api(admin).delete(url, {"confirm": "nope"}, format="json").status_code == 400
    assert (
        api(admin).delete(url, {"confirm": "DELETE"}, format="json").status_code == 204
    )
    assert not Area.objects.filter(pk=empty.pk).exists()
    assert AuditLog.objects.filter(what="area.deleted").exists()


def test_admins_only(api, set_settings, lonely) -> None:
    rider = make_user("rider")
    assert (
        api(rider)
        .delete(f"{AREAS}/{lonely.pk}", {"confirm": "DELETE"}, format="json")
        .status_code
        == 403
    )
