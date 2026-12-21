"""RD1: road routes from our own OSRM, never from the browser.

The rider's position is used for this one request only: it is not stored
or logged, and the cache key rounds it to about 100 m.
"""

from __future__ import annotations

import json
from decimal import ROUND_HALF_UP, Decimal
from urllib.parse import quote
from urllib.request import Request, urlopen

from django.conf import settings
from django.core.cache import cache

from orders.models import Order
from pricing.delivery_fee import distance_km
from settings_store.cache import get_setting

TIMEOUT_SECONDS = 4


def _km(value) -> str:
    return str(Decimal(str(value)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def _answer(line, km, minutes, available, reason=""):
    return {
        "enabled": True,
        "available": available,
        "line": line,
        "distance_km": _km(km),
        "minutes": minutes,
        "reason": reason,
    }


def _ask_osrm(start: tuple[float, float], end: tuple[float, float]) -> dict | None:
    base = getattr(settings, "OSRM_URL", "")
    if not base:
        return None
    points = quote(f"{start[0]},{start[1]};{end[0]},{end[1]}", safe=",;.")
    url = (
        f"{base.rstrip('/')}/route/v1/driving/{points}?overview=full&geometries=geojson"
    )
    try:
        with urlopen(Request(url), timeout=TIMEOUT_SECONDS) as reply:  # noqa: S310
            body = json.load(reply)
    except OSError, ValueError:
        return None
    if body.get("code") != "Ok" or not body.get("routes"):
        return None
    return body["routes"][0]


def route(order: Order, to: str, position: tuple[float, float] | None) -> dict:
    """to is "shop" or "customer"; position is (lng, lat) or None."""
    if not get_setting("in_app_directions_enabled"):
        return {
            "enabled": False,
            "available": False,
            "line": [],
            "distance_km": "0.0",
            "minutes": None,
            "reason": "off",
        }
    shop = (order.shop.location.x, order.shop.location.y)
    if to == "shop":
        end = shop
        start = position
    else:
        if order.pin is None:
            return _answer([], 0, None, False, "no_pin")
        end = (order.pin.x, order.pin.y)
        start = position or shop
    if start is None:
        return _answer([list(end)], 0, None, False, "no_location")

    rounded = (round(start[0], 3), round(start[1], 3))
    key = f"route:{order.pk}:{to}:{rounded[0]}:{rounded[1]}"
    cached = cache.get(key)
    if cached is not None:
        return cached

    found = _ask_osrm(start, end)
    if found:
        answer = _answer(
            found["geometry"]["coordinates"],
            found["distance"] / 1000,
            max(1, round(found["duration"] / 60)),
            True,
        )
    else:
        straight = distance_km((start[1], start[0]), (end[1], end[0]))
        reason = "router_down" if getattr(settings, "OSRM_URL", "") else "no_router"
        answer = _answer([list(start), list(end)], straight, None, False, reason)
    cache.set(key, answer, int(get_setting("route_cache_seconds")))
    return answer
