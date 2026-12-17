"""Remove the test data left by end-to-end and load runs (audit R7).

    python manage.py e2e_cleanup            # delete
    python manage.py e2e_cleanup --dry-run  # only count

Everything that belongs to the test numbers (+63999..., made by e2e_seed)
goes: the orders involving a test customer, test shop or test rider (with
every row that hangs off an order: items, history, cash records, offers,
changes, complaints), the test shops (products, hours, check-ins, bills,
inquiries), the test riders, sessions and accounts. Real accounts, shops
and orders are never touched. All in one transaction.

The audit log stays read-only: a test account it mentions is kept but
switched off (disabled, no sign-in) instead of deleted, with its entries.

UI33-2: on a developer machine only (DJANGO_DEBUG on), --purge-audit also
deletes the audit entries made by test accounts, then the accounts:

    python manage.py e2e_cleanup --purge-audit          # show what goes
    python manage.py e2e_cleanup --purge-audit --yes    # delete

Like e2e_seed it refuses to run unless DJANGO_DEBUG is on or
E2E_SEED_ALLOWED=true, so it never runs in production.
"""

from __future__ import annotations

import logging
from collections import Counter, defaultdict

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import ProtectedError, Q, RestrictedError

from .e2e_seed import TEST_PREFIX, allowed


def delete_test_cash_records(model, keys: list[int]) -> int:
    """Cash records are read-only in the app (their model refuses delete()).
    Here, and only for the cash records of test orders found above, they are
    removed with a plain SQL delete."""
    from django.db import connection

    table = connection.ops.quote_name(model._meta.db_table)
    with connection.cursor() as cursor:
        cursor.execute(f"DELETE FROM {table} WHERE id = ANY(%s)", [list(keys)])
        return cursor.rowcount


def delete_test_audit_entries(user_ids: list[int]) -> int:
    """UI33-2: the audit log refuses delete() in the app, on purpose. Here,
    on a DEBUG machine and only for entries made by test accounts, they are
    removed with a plain SQL delete."""
    from django.db import connection

    from audit.models import AuditLog

    table = connection.ops.quote_name(AuditLog._meta.db_table)
    column = connection.ops.quote_name(AuditLog._meta.get_field("who").column)
    with connection.cursor() as cursor:
        cursor.execute(f"DELETE FROM {table} WHERE {column} = ANY(%s)", [user_ids])
        return cursor.rowcount


def purge(queryset, removed: Counter, depth: int = 0) -> None:
    """Delete the rows, first deleting whatever protects them."""
    if depth > 20:
        raise CommandError("Too many nested protected rows; stopped.")
    while True:
        try:
            _, per_model = queryset.delete()
        except (ProtectedError, RestrictedError) as error:
            blockers = (
                error.protected_objects
                if isinstance(error, ProtectedError)
                else error.restricted_objects
            )
            by_model = defaultdict(list)
            for row in blockers:
                by_model[type(row)].append(row.pk)
            for model, keys in by_model.items():
                if model._meta.label == "cash.CashRecord":
                    removed["cash.CashRecord"] += delete_test_cash_records(model, keys)
                else:
                    purge(model.objects.filter(pk__in=keys), removed, depth + 1)
            continue
        removed.update({label: count for label, count in per_model.items() if count})
        return


class Command(BaseCommand):
    help = "Delete the +63999 test accounts and everything that belongs to them."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Only count.")
        parser.add_argument(
            "--purge-audit",
            action="store_true",
            help="Also delete test accounts' audit entries (DJANGO_DEBUG only).",
        )
        parser.add_argument(
            "--yes", action="store_true", help="Go ahead with --purge-audit."
        )

    def handle(
        self,
        *args,
        dry_run: bool = False,
        purge_audit: bool = False,
        yes: bool = False,
        **options,
    ):
        if not allowed():
            raise CommandError(
                "e2e_cleanup only runs with DJANGO_DEBUG on or E2E_SEED_ALLOWED=true."
            )
        if purge_audit and not settings.DEBUG:
            raise CommandError(
                "--purge-audit only runs with DJANGO_DEBUG on: never on staging "
                "or production, even with E2E_SEED_ALLOWED."
            )
        from accounts.models import Account
        from audit.models import AuditLog
        from catalog.models import Shop
        from orders.models import Order
        from riders.models import Rider

        users = get_user_model().objects.filter(account__mobile__startswith=TEST_PREFIX)
        shops = Shop.objects.filter(owner__in=users)
        riders = Rider.objects.filter(user__in=users)
        orders = Order.objects.filter(
            Q(customer__in=users) | Q(shop__in=shops) | Q(rider__in=riders)
        )
        has_history = AuditLog.objects.filter(who__in=users).values("who")
        to_switch_off = users.filter(pk__in=has_history, is_active=True).count()
        counts = {
            # With --purge-audit the audited ones go too.
            "accounts": (
                users.count()
                if purge_audit
                else users.exclude(pk__in=has_history).count()
            ),
            "shops": shops.count(),
            "riders": riders.count(),
            "orders": orders.count(),
        }
        summary = ", ".join(f"{count} {name}" for name, count in counts.items())
        audit_entries = AuditLog.objects.filter(who__in=users).count()
        if purge_audit and (dry_run or not yes):
            names = sorted(
                {
                    f"{a.name or 'No name'} {a.mobile}"
                    for a in Account.objects.filter(user__in=users)
                }
            )
            self.stdout.write(
                f"Would delete {users.count()} test account(s) and "
                f"{audit_entries} audit entr{'y' if audit_entries == 1 else 'ies'} "
                f"they made, plus {summary}. Add --yes to go ahead."
            )
            for name in names[:20]:
                self.stdout.write(f"  {name}")
            if len(names) > 20:
                self.stdout.write(f"  and {len(names) - 20} more")
            return
        if dry_run:
            self.stdout.write(
                f"Would remove {summary} (and the rows under them), and switch "
                f"off {to_switch_off} test account(s) the audit log refers to."
            )
            return

        removed: Counter = Counter()
        user_ids = [str(pk) for pk in users.values_list("pk", flat=True)]
        with transaction.atomic():
            purge(
                Order.objects.filter(pk__in=list(orders.values_list("pk", flat=True))),
                removed,
            )
            purge(
                Shop.objects.filter(pk__in=list(shops.values_list("pk", flat=True))),
                removed,
            )
            purge(
                Rider.objects.filter(pk__in=list(riders.values_list("pk", flat=True))),
                removed,
            )
            # Sessions signed with an older secret key can't be read; Django
            # warns about each one, which is noise here.
            quiet = logging.getLogger("django.security.SuspiciousSession")
            level, quiet.level = quiet.level, logging.ERROR
            try:
                for session in Session.objects.iterator():
                    if session.get_decoded().get("_auth_user_id") in user_ids:
                        session.delete()
                        removed["sessions.Session"] += 1
            finally:
                quiet.setLevel(level)
            if purge_audit:
                removed["audit.AuditLog"] += delete_test_audit_entries(
                    [int(pk) for pk in user_ids]
                )
            # The audit log is read-only: accounts it mentions are switched
            # off (no sign-in) instead of deleted, and their entries stay.
            audited = set(
                AuditLog.objects.filter(who__in=users).values_list("who", flat=True)
            )
            kept = get_user_model().objects.filter(pk__in=audited)
            switched_off = kept.filter(is_active=True).count()
            Account.objects.filter(user__in=kept).update(status=Account.Status.DISABLED)
            for user in kept:
                user.is_active = False
                user.set_unusable_password()
                user.save(update_fields=["is_active", "password"])
            purge(
                get_user_model()
                .objects.filter(pk__in=[int(pk) for pk in user_ids])
                .exclude(pk__in=audited),
                removed,
            )

        detail = ", ".join(
            f"{count} {label}" for label, count in sorted(removed.items())
        )
        self.stdout.write(self.style.SUCCESS(f"Removed {summary}."))
        if purge_audit:
            gone = removed["audit.AuditLog"]
            self.stdout.write(
                f"Deleted {gone} audit entr{'y' if gone == 1 else 'ies'} made by "
                "test accounts, and those accounts."
            )
        if switched_off:
            self.stdout.write(
                f"Kept {switched_off} test account(s) the audit log refers to, "
                "switched off (they can no longer sign in)."
            )
        if detail:
            self.stdout.write(f"Rows deleted: {detail}")
