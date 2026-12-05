"""A demo world for trying every role locally.

    python manage.py seed_demo              # create (or keep) the demo data
    python manage.py seed_demo --sessions   # also print sign-in cookies

Creates, in the Kalibo area:

    Customer   Juan Dela Cruz, with an order waiting at Lola's Kitchen
    Merchant   Lola's Kitchen: approved food shop, open all day, checked in,
               with a menu (sections, options, a Senior/PWD item)
    Merchant   Kalibo Barber: approved service business (inquiries)
    Merchant   Aling Nena's Sari-sari: waiting for approval
    Rider      Pedro Santos: approved, online, 1,000 in cash
    Rider      Carlo Reyes: waiting for approval
    Admin      Openow Admin: password, authenticator set up on first sign-in

and prints how to sign in as each. Demo numbers start with +63998, so
`e2e_cleanup` (which removes +63999 test data) never touches them. Running
it again keeps what is there. Like e2e_seed it refuses to run unless
DJANGO_DEBUG is on or E2E_SEED_ALLOWED=true, so never in production.
"""

from __future__ import annotations

import json
import os
from datetime import time
from decimal import Decimal
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.contrib.gis.geos import Point
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from core.test_numbers import DEMO_PREFIX  # noqa: E402,F401

from .e2e_seed import allowed, session_for

ADMIN_PASSWORD = os.getenv("DEMO_ADMIN_PASSWORD", "Openow-demo-2026!")

PEOPLE = {
    "customer": ("+639980000001", "customer", "Juan Dela Cruz"),
    "merchant": ("+639980000002", "merchant", "Lola Remedios"),
    "service": ("+639980000003", "merchant", "Mang Ben"),
    "pending_merchant": ("+639980000004", "merchant", "Aling Nena"),
    "rider": ("+639980000005", "rider", "Pedro Santos"),
    "pending_rider": ("+639980000006", "rider", "Carlo Reyes"),
    "admin": ("+639980000009", "admin", "Openow Admin"),
}

MENU = [
    # name, price, section, Senior/PWD discount, options
    (
        "Chicken adobo",
        "250.00",
        "Mains",
        True,
        [("Extra rice", "20.00"), ("Small", "-50.00")],
    ),
    ("Pork sinigang", "180.00", "Mains", True, []),
    ("Pancit canton", "120.00", "Mains", True, [("Add egg", "15.00")]),
    ("Garlic rice", "95.00", "Rice", False, []),
    ("Halo-halo", "85.00", "Desserts", False, []),
    ("Calamansi juice", "45.00", "Drinks", False, []),
]
SERVICES = [
    ("Haircut", "150.00", "Hair"),
    ("Haircut and shave", "220.00", "Hair"),
    ("Beard trim", "80.00", "Grooming"),
]


def person(mobile: str, role: str, name: str):
    from accounts.models import Account

    account = Account.objects.select_related("user").filter(mobile=mobile).first()
    if account is None:
        user = get_user_model().objects.create_user(username=mobile)
        user.set_unusable_password()
        user.save(update_fields=["password"])
        account = Account.objects.create(
            user=user, mobile=mobile, role=role, name=name, verified_at=timezone.now()
        )
    return account.user


def open_all_day(shop, *, reset: bool = False) -> None:
    """All-day hours and today's check-in 'Yes, usual hours'.

    Without reset, what the shop changed while testing (hours, a 'Closed
    today' check-in, a pause) is kept; with reset it is put back to open.
    """
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn, Shop, StoreHours

    if reset:
        shop.hours.all().delete()
        if shop.status != Shop.Status.APPROVED:
            shop.status = Shop.Status.APPROVED
            shop.save(update_fields=["status"])
    if not shop.hours.exists():
        StoreHours.objects.bulk_create(
            StoreHours(shop=shop, day=day, opens=time(0, 0), closes=time(23, 59))
            for day in range(7)
        )
    usual = {
        "answer": DailyCheckIn.Answer.USUAL,
        "opens": None,
        "closes": None,
        "private_reason": "",
        "customer_message": "",
    }
    if reset:
        DailyCheckIn.objects.update_or_create(
            shop=shop, date=local_now().date(), defaults=usual
        )
    else:
        DailyCheckIn.objects.get_or_create(
            shop=shop, date=local_now().date(), defaults=usual
        )


def shop_for(
    owner,
    name: str,
    category,
    area,
    *,
    east_km: float,
    north_km: float,
    status,
    description="",
):
    from catalog.models import Shop

    shop = Shop.objects.filter(owner=owner, name=name).first()
    if shop is None:
        step = 0.00915  # about 1 km at Kalibo's latitude
        shop = Shop.objects.create(
            owner=owner,
            name=name,
            category=category,
            area=area,
            barangay="Poblacion",
            street="Roxas Ave.",
            landmark="Near the plaza",
            description=description,
            location=Point(
                area.center.x + east_km * step,
                area.center.y + north_km * step,
                srid=4326,
            ),
            status=status,
        )
    return shop


class Command(BaseCommand):
    help = "Create a demo customer, shops, riders and admin, and print how to sign in."

    def add_arguments(self, parser):
        parser.add_argument(
            "--sessions",
            action="store_true",
            help="Also print a sign-in cookie (sessionid) for each role.",
        )
        parser.add_argument(
            "--reset",
            action="store_true",
            help="Reopen the demo shops (hours, today's check-in, approval).",
        )

    def handle(self, *args, sessions: bool = False, reset: bool = False, **options):
        if not allowed():
            raise CommandError(
                "seed_demo only runs with DJANGO_DEBUG on or E2E_SEED_ALLOWED=true."
            )
        from catalog.models import Area, Category, Product, ProductOption, Shop
        from riders.models import Rider

        area = Area.objects.filter(name="Kalibo").first() or Area.objects.first()
        if area is None:
            raise CommandError("No areas yet; run the migrations first.")
        food, _ = Category.objects.get_or_create(
            slug="food", defaults={"name": "Food", "kind": Category.Kind.DELIVERY}
        )
        services, _ = Category.objects.get_or_create(
            slug="services",
            defaults={"name": "Services", "kind": Category.Kind.SERVICE},
        )

        with transaction.atomic():
            users = {key: person(*details) for key, details in PEOPLE.items()}

            kitchen = shop_for(
                users["merchant"],
                "Lola's Kitchen",
                food,
                area,
                east_km=1,
                north_km=0,
                status=Shop.Status.APPROVED,
                description="Home-cooked Filipino food.",
            )
            open_all_day(kitchen, reset=reset)
            for position, (name, price, section, discount, extras) in enumerate(MENU):
                product, created = Product.objects.get_or_create(
                    shop=kitchen,
                    name=name,
                    defaults={
                        "price": Decimal(price),
                        "section": section,
                        "discount_eligible": discount,
                        "position": position,
                    },
                )
                if created:
                    for option, change in extras:
                        ProductOption.objects.create(
                            product=product, name=option, price_change=Decimal(change)
                        )

            barber = shop_for(
                users["service"],
                "Kalibo Barber",
                services,
                area,
                east_km=0,
                north_km=1.5,
                status=Shop.Status.APPROVED,
                description="Walk-in haircuts; ask us first.",
            )
            open_all_day(barber, reset=reset)
            for position, (name, price, section) in enumerate(SERVICES):
                Product.objects.get_or_create(
                    shop=barber,
                    name=name,
                    defaults={
                        "price": Decimal(price),
                        "section": section,
                        "position": position,
                    },
                )

            shop_for(
                users["pending_merchant"],
                "Aling Nena's Sari-sari",
                food,
                area,
                east_km=-1,
                north_km=0.5,
                status=Shop.Status.PENDING,
            )

            Rider.objects.get_or_create(
                user=users["rider"],
                defaults={
                    "area": area,
                    "name": "Pedro Santos",
                    "status": Rider.Status.APPROVED,
                    "online": True,
                    "cash_on_hand": Decimal("1000.00"),
                    "location": kitchen.location,
                    "orientation_done_at": timezone.now(),
                },
            )
            Rider.objects.get_or_create(
                user=users["pending_rider"],
                defaults={
                    "area": area,
                    "name": "Carlo Reyes",
                    "status": Rider.Status.PENDING,
                },
            )

            admin = users["admin"]
            if not admin.has_usable_password():
                admin.set_password(ADMIN_PASSWORD)
                admin.save(update_fields=["password"])

        order = self.waiting_order(users["customer"], kitchen)
        self.print_access(order)
        if sessions:
            self.stdout.write(
                json.dumps(
                    {
                        "customer": session_for(users["customer"]),
                        "merchant": session_for(users["merchant"]),
                        "service": session_for(users["service"]),
                        "rider": session_for(users["rider"]),
                        "admin": session_for(admin, admin=True),
                    }
                )
            )

    def waiting_order(self, customer, kitchen):
        """One New order on Lola's Kitchen's board (unless one is waiting).
        None when the shop can't take orders now (closed today, paused...)."""
        from catalog.services import orderable_shop
        from orders.models import Order
        from orders.services import CartLine, Delivery, delivery_km, place_order

        waiting = Order.objects.filter(
            customer=customer, shop=kitchen, status=Order.Status.NEW
        ).first()
        if waiting is not None:
            return waiting
        if not orderable_shop(kitchen):
            return None
        adobo = kitchen.products.get(name="Chicken adobo")
        rice = kitchen.products.get(name="Garlic rice")
        order, _ = place_order(
            customer=customer,
            lines=[
                CartLine(product_id=adobo.pk, quantity=1),
                CartLine(product_id=rice.pk, quantity=2),
            ],
            distance_km=delivery_km(kitchen, None),
            bill=Decimal("1000.00"),
            payment_method="cod",
            idempotency_key=f"demo-{uuid4().hex}",
            delivery=Delivery(
                name="Juan Dela Cruz",
                mobile=PEOPLE["customer"][0],
                barangay="Poblacion",
                street="12 Rizal St.",
                landmark="Blue gate beside the chapel",
            ),
        )
        # C3: the customer confirmed with the SMS code.
        from orders.codes import mark_confirmed

        order = mark_confirmed(order.pk)
        return order

    def print_access(self, order) -> None:
        rows = [
            (
                "Customer",
                "Juan Dela Cruz",
                PEOPLE["customer"][0],
                "/sign-in",
                "Phone code",
            ),
            (
                "Merchant",
                "Lola's Kitchen (food, approved)",
                PEOPLE["merchant"][0],
                "/sign-in",
                "Phone code",
            ),
            (
                "Merchant",
                "Kalibo Barber (service, approved)",
                PEOPLE["service"][0],
                "/sign-in",
                "Phone code",
            ),
            (
                "Merchant",
                "Aling Nena's Sari-sari (pending)",
                PEOPLE["pending_merchant"][0],
                "/sign-in",
                "Phone code",
            ),
            (
                "Rider",
                "Pedro Santos (approved, online, 1,000)",
                PEOPLE["rider"][0],
                "/sign-in",
                "Phone code",
            ),
            (
                "Rider",
                "Carlo Reyes (pending)",
                PEOPLE["pending_rider"][0],
                "/sign-in",
                "Phone code",
            ),
            (
                "Admin",
                "Openow Admin",
                PEOPLE["admin"][0],
                "/admin/login",
                f"Password {ADMIN_PASSWORD}",
            ),
        ]
        width = max(len(row[1]) for row in rows)
        self.stdout.write(
            self.style.SUCCESS(
                "Demo data ready (Kalibo area). Sign in at http://localhost:8080"
            )
        )
        self.stdout.write("")
        for role, name, mobile, page, how in rows:
            self.stdout.write(
                f"  {role:<9} {name:<{width}}  {mobile}  {page:<13} {how}"
            )
        self.stdout.write("")
        self.stdout.write(
            "  Phone codes: in development they are not texted; read them with\n"
            '    docker compose logs worker | grep "Your Openow code"\n'
            "  Admin: after the password, the first sign-in shows a setup key; add it\n"
            "    to an authenticator app (or read codes with manage.py shell using\n"
            "    accounts.totp). Lost it? manage.py reset_admin_mfa "
            f"{PEOPLE['admin'][0]}\n"
        )
        if order is not None:
            self.stdout.write(
                f"  Waiting order: #{order.pk} at Lola's Kitchen "
                "(accept it on the shop's board)."
            )
        else:
            self.stdout.write(
                self.style.WARNING(
                    "  Lola's Kitchen can't take orders right now (closed today, "
                    "outside its hours, or paused), so no waiting order was placed.\n"
                    "    Reopen the demo shops and place it: "
                    "python manage.py seed_demo --reset"
                )
            )
