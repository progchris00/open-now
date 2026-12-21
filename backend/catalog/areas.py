"""A3: service areas, one source of truth.

The admin draws each area as a center and a radius. Areas never overlap, so a
map point belongs to at most one area. Shops get their area from their pin;
customers' pins must be inside the shop's area; riders choose a town.
"""

from __future__ import annotations

from decimal import Decimal

from django.contrib.gis.db.models.functions import Distance
from django.contrib.gis.geos import Point
from django.db import transaction

from audit.log import record

from .models import Area, Shop

OPEN_STATUSES = ("new", "accepted", "preparing", "ready", "with_rider")


class AreaError(Exception):
    """code: areas_overlap | shops_outside | area_has_open_orders"""

    def __init__(self, code: str, message: str, shops: list | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.shops = shops or []


def point(lat: float, lng: float) -> Point:
    return Point(float(lng), float(lat), srid=4326)


def km_between(a: Point, b: Point) -> Decimal:
    from pricing.delivery_fee import distance_km

    return distance_km((a.y, a.x), (b.y, b.x))


def contains(area: Area, where: Point) -> bool:
    return km_between(area.center, where) <= Decimal(str(area.radius_km))


def area_for_point(lat: float, lng: float) -> Area | None:
    """The active area containing the point (nearest center first)."""
    where = point(lat, lng)
    for area in (
        Area.objects.filter(active=True)
        .annotate(far=Distance("center", where))
        .order_by("far")[:5]
    ):
        if Decimal(str(area.far.km)) <= Decimal(str(area.radius_km)):
            return area
    return None


def _overlapping(center: Point, radius_km: Decimal, exclude: int | None) -> Area | None:
    others = Area.objects.filter(active=True)
    if exclude:
        others = others.exclude(pk=exclude)
    for other in others:
        if km_between(other.center, center) < Decimal(str(other.radius_km)) + radius_km:
            return other
    return None


def _shops_outside(area: Area, center: Point, radius_km: Decimal) -> list[Shop]:
    shops = Shop.objects.filter(area=area).exclude(status=Shop.Status.DISABLED)
    return [shop for shop in shops if km_between(center, shop.location) > radius_km]


def _snapshot(area: Area) -> dict:
    return {
        "name": area.name,
        "lat": area.center.y,
        "lng": area.center.x,
        "radius_km": str(area.radius_km),
        "active": area.active,
        "delivery_base_fee": str(area.delivery_base_fee),
        "delivery_per_km": str(area.delivery_per_km),
        "delivery_min_fee": str(area.delivery_min_fee),
    }


@transaction.atomic
def create_area(*, name, province, lat, lng, radius_km, by, **fees) -> Area:
    center = point(lat, lng)
    radius = Decimal(str(radius_km))
    other = _overlapping(center, radius, None)
    if other:
        raise AreaError("areas_overlap", f"It overlaps {other.name}.")
    area = Area.objects.create(
        name=name, province=province, center=center, radius_km=radius, **fees
    )
    record(who=by, what="area.created", target=area, after=_snapshot(area))
    return area


@transaction.atomic
def update_area(area: Area, changes: dict, *, by, confirm: bool = False) -> Area:
    before = _snapshot(area)
    center = (
        point(changes.get("lat", area.center.y), changes.get("lng", area.center.x))
        if "lat" in changes or "lng" in changes
        else area.center
    )
    radius = Decimal(str(changes.get("radius_km", area.radius_km)))
    active = changes.get("active", area.active)

    if not active and area.active:
        from orders.models import Order

        if Order.objects.filter(shop__area=area, status__in=OPEN_STATUSES).exists():
            raise AreaError(
                "area_has_open_orders",
                "Finish the area's open orders before turning it off.",
            )
    reshaped = (
        center != area.center
        or radius != Decimal(str(area.radius_km))
        or (active and not area.active)
    )
    if active and reshaped:
        other = _overlapping(center, radius, area.pk)
        if other:
            raise AreaError("areas_overlap", f"It overlaps {other.name}.")
        outside = _shops_outside(area, center, radius)
        if outside and not confirm:
            raise AreaError(
                "shops_outside",
                f"{len(outside)} shop(s) would be outside the area.",
                shops=[{"id": shop.pk, "name": shop.name} for shop in outside],
            )
        for shop in outside:
            if shop.status != Shop.Status.PAUSED:
                Shop.objects.filter(pk=shop.pk).update(status=Shop.Status.PAUSED)
                record(
                    who=by,
                    what="shop.paused_outside_area",
                    target=shop,
                    before={"status": shop.status},
                    after={"status": Shop.Status.PAUSED},
                )

    for key in (
        "name",
        "province",
        "delivery_base_fee",
        "delivery_per_km",
        "delivery_min_fee",
    ):
        if key in changes:
            setattr(area, key, changes[key])
    area.center = center
    area.radius_km = radius
    area.active = active
    area.save()
    record(
        who=by, what="area.updated", target=area, before=before, after=_snapshot(area)
    )
    return area


def preview(area: Area, lat: float, lng: float, radius_km) -> dict:
    """AD1: before saving a moved or resized area."""
    outside = _shops_outside(area, point(lat, lng), Decimal(str(radius_km)))
    return {
        "shops_outside": len(outside),
        "shops": [{"id": shop.pk, "name": shop.name} for shop in outside],
        "riders": area.riders.count(),
    }


@transaction.atomic
def delete_area(area: Area, *, by) -> None:
    """AD1: only an area nothing uses; otherwise deactivate it."""
    from orders.models import Order

    if (
        area.shops.exists()
        or area.riders.exists()
        or Order.objects.filter(shop__area=area).exists()
    ):
        raise AreaError(
            "area_in_use",
            "Shops, riders or orders use this area. Deactivate it instead.",
        )
    before = _snapshot(area)
    from pricing.models import Barangay

    Barangay.objects.filter(area=area).update(area=None)
    record(who=by, what="area.deleted", target=area, before=before)
    area.delete()
