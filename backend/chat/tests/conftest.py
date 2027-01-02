"""Shared fixtures for the chat tests (L1).

The tests run against the development database inside a transaction that is
rolled back, with the settings cache cleared around it, like the other apps.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

from catalog.tests.factories import (  # noqa: F401  (re-exported)
    ALL_DAY,
    food_category,
    make_area,
    make_product,
    make_shop,
    make_user,
)

BACKEND_ROOT = Path(__file__).resolve().parents[2]

SAMPLE_SETTINGS = {
    "delivery_base_fee": 39,
    "delivery_per_km": 10,
}


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ["DJANGO_SETTINGS_MODULE"] = "config.test_settings"

    import django

    django.setup()


@pytest.fixture(scope="session", autouse=True)
def migrated_database() -> None:
    configure_django()

    from django.core.management import call_command

    call_command("migrate", interactive=False, verbosity=0)


@pytest.fixture
def rollback(migrated_database):
    from django.db import transaction

    from settings_store.cache import invalidate_settings_cache

    invalidate_settings_cache()
    with transaction.atomic():
        yield
        transaction.set_rollback(True)
    invalidate_settings_cache()


@pytest.fixture
def set_settings(rollback):
    from settings_store.cache import invalidate_settings_cache
    from settings_store.models import Setting

    def apply(**values: object) -> None:
        for key, value in values.items():
            updated = Setting.objects.filter(key=key).update(value=value)
            assert updated == 1, f"Setting {key!r} is not seeded"
        invalidate_settings_cache()

    apply(**SAMPLE_SETTINGS)
    return apply


@pytest.fixture
def api():
    from rest_framework.test import APIClient

    def client(user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user=user)
        return c

    return client


@pytest.fixture
def area(set_settings):
    """A fresh pilot area, so tests never see each other's shops."""
    return make_area()


@pytest.fixture
def food(set_settings):
    return food_category()


@pytest.fixture
def sent_sms(monkeypatch):
    """Capture the texts queued by the accounts app instead of sending them."""
    sent: list[dict] = []

    from accounts import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent
