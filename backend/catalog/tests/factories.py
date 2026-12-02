"""Test factories for catalog rows, shared by every app's tests.

Each call makes fresh rows (unique names and numbers) so tests never see
each other's data in the shared development database.
"""

from __future__ import annotations

from datetime import time
from decimal import Decimal
from uuid import uuid4

ALL_DAY = (time(0, 0), time(23, 59, 59))


def make_user(role: str = "customer"):
    from django.contrib.auth import get_user_model

    from accounts.models import Account

    user = get_user_model().objects.create_user(username=f"t-{role}-{uuid4().hex}")
    # "+6391...": never the +63999 test-number range, whose shops customers
    # don't see (F2); a random "+639..." hit it about once in 100 runs.
    mobile = "+6391" + str(uuid4().int)[:8]
    Account.objects.create(user=user, role=role, mobile=mobile)
    return user


def make_area(**extra):
    from django.contrib.gis.geos import Point

    from catalog.models import Area

    values = {
        "name": f"Test town {uuid4().hex[:8]}",
        "province": "Antique",
        "center": Point(121.9431, 10.7447, srid=4326),
        **extra,
    }
    return Area.objects.create(**values)


def food_category():
    from catalog.models import Category

    category, _ = Category.objects.get_or_create(
        slug="food", defaults={"name": "Food", "kind": Category.Kind.DELIVERY}
    )
    return category


def make_shop(
    area=None,
    category=None,
    *,
    owner=None,
    name=None,
    hours=ALL_DAY,
    status="approved",
    **extra,
):
    """An approved shop about 1 km east of the area center, open `hours` daily.

    hours=None makes a shop that is closed every day.
    """
    from django.contrib.gis.geos import Point

    from catalog.models import Shop, StoreHours

    area = area or make_area()
    center = area.center
    shop = Shop.objects.create(
        owner=owner or make_user("merchant"),
        name=name or f"Shop {uuid4().hex[:6]}",
        category=category or food_category(),
        area=area,
        barangay="Poblacion",
        street="Rizal St.",
        landmark="Near the plaza",
        location=Point(center.x + 0.00915, center.y, srid=4326),
        status=status,
        **extra,
    )
    for day in range(7):
        if hours is None:
            StoreHours.objects.create(shop=shop, day=day, closed=True)
        else:
            StoreHours.objects.create(
                shop=shop, day=day, opens=hours[0], closes=hours[1]
            )
    return shop


def make_product(shop, name=None, price="100.00", **extra):
    from catalog.models import Product

    return Product.objects.create(
        shop=shop,
        name=name or f"Item {uuid4().hex[:6]}",
        price=Decimal(str(price)),
        **extra,
    )
