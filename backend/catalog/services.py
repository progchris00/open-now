"""Shop listing rules (S1-09.1).

list_area_shops() returns an area's approved shops, open ones first, each with
whether it can take an order now and a delivery fee estimate to the area
center. The fee comes from pricing (delivery_base_fee, delivery_per_km).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal

from pricing.delivery_fee import quote_delivery_fee

from .hours import is_open, todays_hours
from .models import Area, Shop


@dataclass(frozen=True)
class ListedShop:
    shop: Shop
    is_open: bool
    can_order: bool
    delivery_fee_estimate: Decimal
    opens: str | None
    closes: str | None


def lat_lng(point) -> tuple[float, float]:
    return (point.y, point.x)


def listed(shop: Shop, area: Area, now: datetime | None = None) -> ListedShop:
    open_now = is_open(shop, now)
    hours = todays_hours(shop, now)
    return ListedShop(
        shop=shop,
        is_open=open_now,
        can_order=open_now and not area.paused,
        delivery_fee_estimate=quote_delivery_fee(
            lat_lng(shop.location), pin=lat_lng(area.center)
        ),
        opens=hours.opens.strftime("%H:%M") if hours and hours.opens else None,
        closes=hours.closes.strftime("%H:%M") if hours and hours.closes else None,
    )


def list_area_shops(area: Area, now: datetime | None = None) -> list[ListedShop]:
    shops = (
        Shop.objects.filter(area=area, status=Shop.Status.APPROVED)
        .select_related("category")
        .prefetch_related("hours")
    )
    rows = [listed(shop, area, now) for shop in shops]
    return sorted(rows, key=lambda row: (not row.is_open, row.shop.name.lower()))
