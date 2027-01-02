"""Shared fixtures for the accounts tests (S1-10, S1-11).

Like the other apps, the tests run against the development database inside a
transaction that is rolled back, with the settings cache cleared around it.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from uuid import uuid4

import pytest

BACKEND_ROOT = Path(__file__).resolve().parents[2]

SAMPLE_SETTINGS = {
    "otp_expiry_minutes": 5,
    "session_days": 30,
    "otp_max_attempts": 5,
    "otp_block_minutes": 15,
    "otp_resend_seconds": 60,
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
def sent_sms(monkeypatch):
    """Capture the texts the accounts app queues instead of sending them."""
    sent: list[dict] = []

    from accounts import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


@pytest.fixture
def mobile() -> str:
    """A fresh valid PH mobile number, so tests never share codes."""
    return "09" + str(uuid4().int)[:9]


@pytest.fixture
def api():
    from rest_framework.test import APIClient

    def client(user=None):
        c = APIClient()
        if user is not None:
            c.force_authenticate(user=user)
        return c

    return client


def make_user(role: str):
    from django.contrib.auth import get_user_model

    from accounts.models import Account

    user = get_user_model().objects.create_user(username=f"acct-{uuid4().hex}")
    Account.objects.create(user=user, role=role, mobile="+639" + str(uuid4().int)[:9])
    return user
