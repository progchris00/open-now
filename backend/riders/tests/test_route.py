"""RD1: directions inside the app, on our own map.

- GET /api/rider/orders/{id}/route?to=shop|customer&lat=&lng= asks our own
  OSRM (OSRM_URL) for the road route; the browser never calls a router.
  Answer: line ([lng, lat] points), distance_km, minutes, available.
- If OSRM is down, unset or has no route: a straight line and the distance,
  available=false (never an error, never a blank map).
- No rider position: to the customer starts at the shop; to the shop has
  no route (reason no_location).
- Answers are cached route_cache_seconds per order, step and ~100 m.
- Only the order's rider (404 otherwise); in_app_directions_enabled off
  answers enabled=false. The rider's position is never stored.
"""

from __future__ import annotations

import io
import json
from unittest.mock import patch

import pytest
from django.core.cache import cache

from catalog.tests.factories import make_user


@pytest.fixture(autouse=True)
def osrm(set_settings):
    from django.test import override_settings

    set_settings(in_app_directions_enabled=True, route_cache_seconds=60)
    cache.clear()
    with override_settings(OSRM_URL="http://osrm:5000"):
        yield
    cache.clear()


def osrm_reply(km=1.8, minutes=7):
    body = {
        "code": "Ok",
        "routes": [
            {
                "distance": km * 1000,
                "duration": minutes * 60,
                "geometry": {"coordinates": [[122.36, 11.7], [122.37, 11.71]]},
            }
        ],
    }
    return io.BytesIO(json.dumps(body).encode())


def get(flow, user=None, **query):
    order = flow["order"]
    user = user or flow["rider"].user
    return flow["api"](user).get(f"/api/rider/orders/{order.pk}/route", query)


def test_road_route_from_our_osrm(flow) -> None:
    with patch("riders.routing.urlopen", return_value=osrm_reply()) as call:
        data = get(flow, to="shop", lat=11.69, lng=122.35).json()
    assert data == {
        "enabled": True,
        "available": True,
        "line": [[122.36, 11.7], [122.37, 11.71]],
        "distance_km": "1.8",
        "minutes": 7,
        "reason": "",
    }
    url = call.call_args.args[0].full_url
    assert url.startswith("http://osrm:5000/route/v1/driving/122.35,11.69;")


def test_osrm_down_gives_a_straight_line(flow) -> None:
    with patch("riders.routing.urlopen", side_effect=OSError("down")):
        data = get(flow, to="shop", lat=11.69, lng=122.35).json()
    assert data["available"] is False and data["reason"] == "router_down"
    assert len(data["line"]) == 2 and data["minutes"] is None
    assert float(data["distance_km"]) > 0


def test_to_the_customer_starts_at_the_shop_without_a_position(flow) -> None:
    from django.contrib.gis.geos import Point

    from orders.models import Order

    Order.objects.filter(pk=flow["order"].pk).update(
        pin=Point(122.37, 11.71, srid=4326)
    )
    shop = flow["shop"].location
    with patch("riders.routing.urlopen", return_value=osrm_reply()) as call:
        assert get(flow, to="customer").json()["available"] is True
    assert f"/{shop.x},{shop.y};122.37,11.71" in call.call_args.args[0].full_url
    no_position = get(flow, to="shop").json()
    assert no_position["available"] is False
    assert no_position["reason"] == "no_location"


def test_answers_are_cached(flow) -> None:
    with patch("riders.routing.urlopen", return_value=osrm_reply()) as call:
        get(flow, to="shop", lat=11.69, lng=122.35)
        get(flow, to="shop", lat=11.6901, lng=122.3501)
    assert call.call_count == 1


def test_only_the_orders_rider(flow) -> None:
    other = make_user("rider")
    assert get(flow, user=other, to="shop").status_code in (403, 404)
    assert get(flow, to="moon").status_code == 400


def test_switched_off(flow, set_settings) -> None:
    set_settings(in_app_directions_enabled=False)
    with patch("riders.routing.urlopen") as call:
        assert get(flow, to="shop", lat=11.69, lng=122.35).json()["enabled"] is False
    call.assert_not_called()
