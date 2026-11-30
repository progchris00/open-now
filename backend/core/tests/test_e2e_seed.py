"""The e2e_seed command (S4-13.1) makes the sample world and never runs in
production."""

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


def test_seed_makes_the_sample_world(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    from catalog.models import Shop
    from catalog.services import orderable_shop
    from orders.services import delivery_km
    from riders.models import Rider

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_seed", stdout=out)
    data = json.loads(out.getvalue().strip().splitlines()[-1])

    shop = Shop.objects.get(pk=data["shop_id"])
    assert orderable_shop(shop)
    assert delivery_km(shop, None) == 2
    assert sorted(shop.products.values_list("name", "price")) == [
        ("Chicken adobo", 250),
        ("Garlic rice", 95),
    ]
    riders = Rider.objects.filter(
        online=True, user__account__mobile__startswith="+63999"
    )
    assert riders.count() == 1
    assert riders.get().cash_on_hand == 1000
    assert set(data["sessions"]) == {"customer", "merchant", "rider", "admin"}


def test_seed_refuses_outside_test_setups(db, monkeypatch) -> None:
    from django.core.management import call_command
    from django.core.management.base import CommandError
    from django.test import override_settings

    monkeypatch.delenv("E2E_SEED_ALLOWED", raising=False)
    with override_settings(DEBUG=False), pytest.raises(CommandError):
        call_command("e2e_seed", stdout=StringIO())
