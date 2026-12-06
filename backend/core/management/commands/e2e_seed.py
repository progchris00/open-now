"""Fresh test accounts for the end-to-end suites (S4-13.1).

    python manage.py e2e_seed

Makes a shop with the sample menu (Chicken adobo 250, Garlic rice 95),
open all day and checked in today, placed 2 km from the Kalibo center so
the delivery fee is the sample 59 with the seeded fee settings; a customer;
the shop owner (--customers N makes N customers, for the load test, S4-14.1);
an approved rider online at the shop with 1,000 in
cash; and an admin whose session already passed the password and
authenticator step (for the screen checks, S4-15.1). Test riders older
than STALE_MINUTES go offline so offers come to this run's rider; riders
of runs going on in parallel are left alone. Prints one JSON line: the
shop id and a session key per role.

Test numbers start with +63999. It refuses to run unless DJANGO_DEBUG is on
or E2E_SEED_ALLOWED=true (staging), so it never runs in production.
"""

from __future__ import annotations

import json
import math
import os
import secrets
from datetime import time, timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import (
    BACKEND_SESSION_KEY,
    HASH_SESSION_KEY,
    SESSION_KEY,
    get_user_model,
)
from django.contrib.gis.geos import Point
from django.contrib.sessions.backends.db import SessionStore
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from core.test_numbers import TEST_PREFIX  # noqa: E402

STALE_MINUTES = 10
SAMPLE_KM = Decimal("2.000")


def allowed() -> bool:
    return settings.DEBUG or os.environ.get("E2E_SEED_ALLOWED", "").lower() == "true"


def test_mobile() -> str:
    return f"{TEST_PREFIX}{secrets.randbelow(10**7):07d}"


def make_account(role: str):
    from accounts.models import Account

    mobile = test_mobile()
    while Account.objects.filter(mobile=mobile).exists():
        mobile = test_mobile()
    user = get_user_model().objects.create_user(username=mobile)
    user.set_unusable_password()
    user.save(update_fields=["password"])
    Account.objects.create(
        user=user,
        mobile=mobile,
        role=role,
        name=f"E2E {role}",
        verified_at=timezone.now(),
    )
    return user


def session_for(user, *, admin: bool = False) -> str:
    from accounts.admin_auth import VERIFIED

    store = SessionStore()
    if admin:
        store[VERIFIED] = user.pk
    store[SESSION_KEY] = str(user.pk)
    store[BACKEND_SESSION_KEY] = "django.contrib.auth.backends.ModelBackend"
    store[HASH_SESSION_KEY] = user.get_session_auth_hash()
    store.create()
    return store.session_key


def point_at(center: Point, km: Decimal) -> Point:
    """A point `km` from the center (to the metre) at a random bearing, so
    every run's shop, with its rider beside it, has its own spot and the
    offer goes to that run's rider (the nearest)."""
    from pricing.delivery_fee import distance_km

    bearing = secrets.randbelow(360_000) / 1000
    east, north = math.cos(math.radians(bearing)), math.sin(math.radians(bearing))

    def at(step: float) -> Point:
        return Point(center.x + east * step, center.y + north * step, srid=4326)

    low, high = 0.0, 0.1
    for _ in range(60):
        middle = (low + high) / 2
        point = at(middle)
        away = distance_km((center.y, center.x), (point.y, point.x))
        if away == km:
            return point
        low, high = (middle, high) if away < km else (low, middle)
    raise CommandError("Could not place the test shop at the sample distance.")


class Command(BaseCommand):
    help = "Create fresh test accounts for the end-to-end suites."

    def add_arguments(self, parser):
        parser.add_argument(
            "--customers",
            type=int,
            default=1,
            help="How many test customers (the load test uses one per user).",
        )

    def handle(self, *args, **options):
        if not allowed():
            raise CommandError(
                "e2e_seed only runs with DJANGO_DEBUG on or E2E_SEED_ALLOWED=true."
            )
        from catalog.hours import local_now
        from catalog.models import (
            Area,
            Category,
            DailyCheckIn,
            Product,
            Shop,
            StoreHours,
        )
        from riders.models import Rider

        area = Area.objects.filter(name="Kalibo").first() or Area.objects.first()
        if area is None:
            raise CommandError("No areas yet; run the migrations first.")
        food, _ = Category.objects.get_or_create(
            slug="food", defaults={"name": "Food", "kind": Category.Kind.DELIVERY}
        )

        with transaction.atomic():
            stale = timezone.now() - timedelta(minutes=STALE_MINUTES)
            Rider.objects.filter(
                user__account__mobile__startswith=TEST_PREFIX, created_at__lt=stale
            ).update(online=False)
            owner = make_account("merchant")
            location = point_at(area.center, SAMPLE_KM)
            shop = Shop.objects.create(
                owner=owner,
                name=f"E2E Kitchen {secrets.token_hex(2)}",
                category=food,
                area=area,
                barangay="Poblacion",
                street="Rizal St.",
                landmark="Near the plaza",
                location=location,
                status=Shop.Status.APPROVED,
            )
            StoreHours.objects.bulk_create(
                StoreHours(shop=shop, day=day, opens=time(0, 0), closes=time(23, 59))
                for day in range(7)
            )
            DailyCheckIn.objects.create(
                shop=shop, date=local_now().date(), answer=DailyCheckIn.Answer.USUAL
            )
            adobo = Product.objects.create(
                shop=shop, name="Chicken adobo", price=Decimal("250.00")
            )
            rice = Product.objects.create(
                shop=shop, name="Garlic rice", price=Decimal("95.00")
            )

            customers = [
                make_account("customer") for _ in range(max(1, options["customers"]))
            ]
            customer = customers[0]
            # C6: the seeded customer always starts without survey answers.
            from catalog.models import CustomerPreference

            CustomerPreference.objects.filter(user__in=customers).delete()
            admin = make_account("admin")
            rider_user = make_account("rider")
            Rider.objects.create(
                user=rider_user,
                area=area,
                name="E2E Rider",
                status=Rider.Status.APPROVED,
                online=True,
                cash_on_hand=Decimal("1000.00"),
                location=location,
                orientation_done_at=timezone.now(),
            )

        self.stdout.write(
            json.dumps(
                {
                    "shop_id": shop.pk,
                    # C8: checkout needs a pin. The area centre keeps the
                    # same distance (and fee) as an order without a pin.
                    "customer_pin": {
                        "lat": area.center.y,
                        "lng": area.center.x,
                    },
                    "area_id": area.pk,
                    "product_ids": [adobo.pk, rice.pk],
                    "customer_sessions": [session_for(user) for user in customers],
                    "sessions": {
                        "customer": session_for(customer),
                        "merchant": session_for(owner),
                        "rider": session_for(rider_user),
                        "admin": session_for(admin, admin=True),
                    },
                }
            )
        )
