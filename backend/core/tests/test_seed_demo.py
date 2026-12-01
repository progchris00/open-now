"""A demo world for trying every role locally (manage.py seed_demo).

One command fills the development database with:
- a customer (with an order waiting at the food shop),
- an approved food shop with a menu and options, open and checked in today,
- an approved service business with services,
- a shop and a rider waiting for approval (for the admin approvals page),
- an approved rider, online with 1,000 in cash,
- an admin with a password (the authenticator is set up on first sign-in),
and prints how to sign in as each. Demo numbers start with +63998, so the
e2e cleanup never removes them. Running it again changes nothing. Like
e2e_seed it refuses to run in production.
"""

from __future__ import annotations

import json
import os
import sys
from io import StringIO
from pathlib import Path

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def db():
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.test_settings")
    import django

    django.setup()
    from django.core.management import call_command
    from django.db import transaction

    call_command("migrate", interactive=False, verbosity=0)
    with transaction.atomic():
        yield
        transaction.set_rollback(True)


def run(*args: str) -> str:
    from django.core.management import call_command
    from django.test import override_settings

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("seed_demo", *args, stdout=out)
    return out.getvalue()


def demo_accounts():
    from accounts.models import Account

    return Account.objects.filter(mobile__startswith="+63998")


def test_every_role_is_ready_to_use(db) -> None:
    from catalog.models import Shop
    from catalog.services import orderable_shop
    from orders.models import Order
    from riders.models import Rider

    output = run()

    roles = sorted(demo_accounts().values_list("role", flat=True))
    assert roles.count("customer") == 1
    assert roles.count("merchant") == 3
    assert roles.count("rider") == 2
    assert roles.count("admin") == 1

    food = Shop.objects.get(name="Lola's Kitchen")
    barber = Shop.objects.get(name="Kalibo Barber")
    pending = Shop.objects.get(name="Aling Nena's Sari-sari")
    assert orderable_shop(food) and food.products.count() >= 4
    assert food.products.get(name="Chicken adobo").options.exists()
    assert barber.category.kind == "service" and barber.products.exists()
    assert pending.status == "pending"

    riders = Rider.objects.filter(user__account__mobile__startswith="+63998")
    assert riders.filter(status="approved", online=True, cash_on_hand=1000).count() == 1
    assert riders.filter(status="pending").count() == 1

    customer = demo_accounts().get(role="customer").user
    assert Order.objects.filter(customer=customer, shop=food, status="new").exists()

    admin = demo_accounts().get(role="admin").user
    assert admin.has_usable_password()

    for text in (
        "Customer",
        "Merchant",
        "Rider",
        "Admin",
        "/sign-in",
        "/admin/login",
        "+63998",
    ):
        assert text in output


def test_running_again_changes_nothing(db) -> None:
    from catalog.models import Product, Shop
    from orders.models import Order

    run()
    before = (
        demo_accounts().count(),
        Shop.objects.count(),
        Product.objects.count(),
        Order.objects.count(),
    )

    run()

    after = (
        demo_accounts().count(),
        Shop.objects.count(),
        Product.objects.count(),
        Order.objects.count(),
    )
    assert after == before


def test_sessions_option_prints_sign_in_cookies(db) -> None:
    output = run("--sessions")

    line = output.strip().splitlines()[-1]
    sessions = json.loads(line)
    assert set(sessions) >= {"customer", "merchant", "rider", "admin"}


def test_admin_password_signs_in(db) -> None:
    from rest_framework.test import APIClient

    run()
    admin = demo_accounts().get(role="admin")

    reply = APIClient().post(
        "/api/admin/login",
        {"mobile": admin.mobile, "password": "Openow-demo-2026!"},
        format="json",
    )

    assert reply.status_code == 200
    assert reply.json()["next"] in {"enrol", "code"}


def test_demo_data_survives_the_e2e_cleanup(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    run()
    before = demo_accounts().count()

    with override_settings(DEBUG=True):
        call_command("e2e_cleanup", stdout=StringIO())

    assert demo_accounts().count() == before


def test_refuses_outside_development(db, monkeypatch) -> None:
    from django.core.management import call_command
    from django.core.management.base import CommandError
    from django.test import override_settings

    monkeypatch.delenv("E2E_SEED_ALLOWED", raising=False)
    with override_settings(DEBUG=False), pytest.raises(CommandError):
        call_command("seed_demo", stdout=StringIO())


def close_the_kitchen_today():
    """What the shop did on the local database: 'Closed today' at check-in."""
    from catalog.hours import local_now
    from catalog.models import DailyCheckIn, Shop

    kitchen = Shop.objects.get(name="Lola's Kitchen")
    DailyCheckIn.objects.update_or_create(
        shop=kitchen,
        date=local_now().date(),
        defaults={
            "answer": DailyCheckIn.Answer.CLOSED,
            "customer_message": "Closed",
            "private_reason": DailyCheckIn.Reason.PERSONAL,
        },
    )
    return kitchen


def test_a_closed_demo_shop_is_explained_not_a_crash(db) -> None:
    from orders.models import Order

    run()
    kitchen = close_the_kitchen_today()
    Order.objects.filter(shop=kitchen).update(status="cancelled")

    output = run()

    assert "Lola's Kitchen can't take orders right now" in output
    assert "--reset" in output
    assert not Order.objects.filter(shop=kitchen, status="new").exists()


def test_reset_reopens_the_demo_shops(db) -> None:
    from catalog.services import orderable_shop
    from orders.models import Order

    run()
    kitchen = close_the_kitchen_today()
    kitchen.hours.all().delete()
    Order.objects.filter(shop=kitchen).update(status="cancelled")

    run("--reset")

    kitchen.refresh_from_db()
    assert orderable_shop(kitchen)
    assert kitchen.hours.count() == 7
    assert Order.objects.filter(shop=kitchen, status="new").exists()
