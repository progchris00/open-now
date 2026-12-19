"""Remove the test data left by end-to-end and load runs (audit R7).

    python manage.py e2e_cleanup [--dry-run]

Deletes everything that belongs to the test numbers (+63999...) made by
e2e_seed: their accounts, the test shops with products, hours and check-ins,
the test riders, and every order involving them with the rows that hang off
an order (items, history, cash records, offers, changes, complaints). Real
accounts and their orders are never touched. Like e2e_seed it refuses to run
unless DJANGO_DEBUG is on or E2E_SEED_ALLOWED=true.
"""

from __future__ import annotations

import json
import os
import sys
from decimal import Decimal
from io import StringIO
from pathlib import Path
from uuid import uuid4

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


def seed() -> dict:
    from django.core.management import call_command
    from django.test import override_settings

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_seed", stdout=out)
    return json.loads(out.getvalue().strip().splitlines()[-1])


def order_with_cash(shop, customer):
    """A delivered-looking order at the shop, with a cash record."""
    from cash.models import CashRecord
    from orders.models import Order, OrderItem, OrderStatusHistory

    product = shop.products.first()
    order = Order.objects.create(
        customer=customer,
        shop=shop,
        status="delivered",
        items_total=Decimal("250.00"),
        delivery_fee=Decimal("59.00"),
        service_fee=Decimal("5.00"),
        discount=Decimal("0"),
        total=Decimal("314.00"),
        bill=Decimal("500.00"),
        change=Decimal("186.00"),
        idempotency_key=uuid4().hex,
        request_fingerprint="0" * 64,
    )
    OrderItem.objects.create(
        order=order,
        product=product,
        name=product.name,
        unit_price=product.price,
        quantity=1,
        line_total=product.price,
    )
    OrderStatusHistory.objects.create(order=order, status="new", changed_by=customer)
    CashRecord.objects.create(
        order=order,
        type="customer_payment",
        amount=Decimal("314.00"),
        from_party="customer",
        to_party="rider",
    )
    return order


def real_world():
    """A real (non-test) shop, customer and order that must survive."""
    from catalog.tests.factories import make_product, make_shop, make_user

    shop = make_shop(name="Real Carinderia")
    make_product(shop, "Real adobo", "250.00")
    customer = make_user("customer")
    return order_with_cash(shop, customer)


def test_cleanup_removes_the_test_world(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    from accounts.models import Account
    from catalog.models import Shop
    from orders.models import Order
    from riders.models import Rider

    data = seed()
    test_shop = Shop.objects.get(pk=data["shop_id"])
    test_customer = (
        Account.objects.filter(mobile__startswith="+63999", role="customer")
        .first()
        .user
    )
    test_order = order_with_cash(test_shop, test_customer)
    real_order = real_world()

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_cleanup", stdout=out)

    assert not Account.objects.filter(mobile__startswith="+63999").exists()
    assert not Shop.objects.filter(pk=test_shop.pk).exists()
    assert not Rider.objects.filter(user__account__mobile__startswith="+63999").exists()
    assert not Order.objects.filter(pk=test_order.pk).exists()
    assert Order.objects.filter(pk=real_order.pk).exists()
    assert Shop.objects.filter(name="Real Carinderia").exists()
    assert "Removed" in out.getvalue()


def test_dry_run_only_counts(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    from accounts.models import Account

    seed()
    before = Account.objects.filter(mobile__startswith="+63999").count()

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_cleanup", "--dry-run", stdout=out)

    assert Account.objects.filter(mobile__startswith="+63999").count() == before
    assert "Would remove" in out.getvalue()


def test_refuses_outside_test_setups(db, monkeypatch) -> None:
    from django.core.management import call_command
    from django.core.management.base import CommandError
    from django.test import override_settings

    monkeypatch.delenv("E2E_SEED_ALLOWED", raising=False)
    with override_settings(DEBUG=False), pytest.raises(CommandError):
        call_command("e2e_cleanup", stdout=StringIO())


def test_audit_history_is_kept(db) -> None:
    """The audit log is read-only: a test account it mentions is switched
    off (no sign-in) instead of deleted, and its entries stay."""
    from django.core.management import call_command
    from django.test import override_settings

    from accounts.models import Account
    from audit.log import record
    from audit.models import AuditLog

    seed()
    account = Account.objects.filter(
        mobile__startswith="+63999", role="merchant"
    ).first()
    record(who=account.user, what="product.saved", target=account)
    entries = AuditLog.objects.filter(who=account.user).count()

    with override_settings(DEBUG=True):
        call_command("e2e_cleanup", stdout=StringIO())

    account.refresh_from_db()
    account.user.refresh_from_db()
    assert account.status == Account.Status.DISABLED
    assert account.user.is_active is False
    assert not account.user.has_usable_password()
    assert AuditLog.objects.filter(who=account.user).count() == entries
    others = Account.objects.filter(mobile__startswith="+63999").exclude(pk=account.pk)
    assert not others.exists()


def _audited_test_admin():
    from accounts.models import Account
    from audit.log import record

    seed()
    account = Account.objects.filter(mobile__startswith="+63999").first()
    record(who=account.user, what="product.saved", target=account)
    return account


def test_purge_audit_removes_test_accounts_and_their_entries_ui33(db) -> None:
    """UI33-2: with --purge-audit --yes on a DEBUG machine, a test account
    the audit log mentions is deleted together with its entries."""
    from django.core.management import call_command
    from django.test import override_settings

    from accounts.models import Account
    from audit.log import record
    from audit.models import AuditLog
    from catalog.tests.factories import make_user

    real = make_user("admin")
    record(who=real, what="settings.changed", target=real.account)
    account = _audited_test_admin()
    real_entries = AuditLog.objects.filter(who=real).count()

    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_cleanup", "--purge-audit", "--yes", stdout=out)

    assert not Account.objects.filter(mobile__startswith="+63999").exists()
    assert not AuditLog.objects.filter(who_id=account.user_id).exists()
    assert AuditLog.objects.filter(who=real).count() == real_entries
    assert "audit entr" in out.getvalue()


def test_purge_audit_needs_yes_ui33(db) -> None:
    from django.core.management import call_command
    from django.test import override_settings

    from accounts.models import Account

    _audited_test_admin()
    out = StringIO()
    with override_settings(DEBUG=True):
        call_command("e2e_cleanup", "--purge-audit", stdout=out)
    assert "Would delete" in out.getvalue()
    assert Account.objects.filter(mobile__startswith="+63999").exists()


def test_purge_audit_refused_without_debug_ui33(db, monkeypatch) -> None:
    """Never on staging: E2E_SEED_ALLOWED alone is not enough."""
    from django.core.management import call_command
    from django.core.management.base import CommandError
    from django.test import override_settings

    _audited_test_admin()
    monkeypatch.setenv("E2E_SEED_ALLOWED", "true")
    with override_settings(DEBUG=False), pytest.raises(CommandError, match="DEBUG"):
        call_command("e2e_cleanup", "--purge-audit", "--yes", stdout=StringIO())
