"""UI10-8: an online rider's phone shares its position for dispatch and the
admin live map; it is kept only while online."""

from __future__ import annotations

from decimal import Decimal

import pytest

from catalog.tests.factories import make_user

URL = "/api/rider/location"


@pytest.fixture
def rider(area):
    from django.core.cache import cache

    from riders.models import Rider

    cache.clear()
    return Rider.objects.create(
        user=make_user("rider"),
        area=area,
        status="approved",
        online=True,
        cash_on_hand=Decimal("500"),
    )


def test_online_rider_shares_a_good_fix(api, rider) -> None:
    reply = api(rider.user).post(
        URL, {"lat": 11.7, "lng": 122.36, "accuracy": 25}, format="json"
    )
    assert reply.status_code == 204, reply.content
    rider.refresh_from_db()
    assert round(rider.location.y, 2) == 11.7 and rider.location_at is not None


def test_rules(api, rider) -> None:
    client = api(rider.user)
    assert (
        client.post(
            URL, {"lat": 11.7, "lng": 122.36, "accuracy": 500}, format="json"
        ).status_code
        == 400
    )
    assert (
        client.post(
            URL, {"lat": 95, "lng": 122.36, "accuracy": 10}, format="json"
        ).status_code
        == 400
    )
    assert (
        client.post(
            URL, {"lat": 11.7, "lng": 122.36, "accuracy": 10}, format="json"
        ).status_code
        == 204
    )
    # A second fix within 20 seconds is ignored, not an error.
    assert (
        client.post(
            URL, {"lat": 11.8, "lng": 122.36, "accuracy": 10}, format="json"
        ).status_code
        == 204
    )
    rider.refresh_from_db()
    assert round(rider.location.y, 2) == 11.7
    assert (
        api(make_user("customer"))
        .post(URL, {"lat": 1, "lng": 1, "accuracy": 1}, format="json")
        .status_code
        == 403
    )


def test_offline_riders_are_refused_and_going_offline_forgets(api, rider) -> None:
    client = api(rider.user)
    client.post(URL, {"lat": 11.7, "lng": 122.36, "accuracy": 10}, format="json")
    client.post("/api/rider/offline")
    rider.refresh_from_db()
    assert rider.location is None and rider.location_at is None
    assert (
        client.post(
            URL, {"lat": 11.7, "lng": 122.36, "accuracy": 10}, format="json"
        ).status_code
        == 409
    )


def test_admin_live_map_shows_fresh_positions(api, rider) -> None:
    api(rider.user).post(
        URL, {"lat": 11.7, "lng": 122.36, "accuracy": 10}, format="json"
    )
    body = api(make_user("admin")).get("/api/admin/live-map").json()
    assert [r["id"] for r in body["riders"]] == [rider.pk]
