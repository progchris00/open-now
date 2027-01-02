"""UI31-7: recovery: set an admin's access from the server.

python manage.py set_admin_access +639171234567 full
"""

from __future__ import annotations

from django.core.management.base import BaseCommand, CommandError

from accounts.models import Account
from accounts.phone import normalize_mobile


class Command(BaseCommand):
    help = "Set an admin's role (see accounts/roles.py)."

    def add_arguments(self, parser):
        parser.add_argument("mobile")
        parser.add_argument(
            "access",
            choices=[
                "full",
                "support",
                "finance",
                "operations",
                "onboarding",
                "trust",
                "viewer",
            ],
        )

    def handle(self, mobile, access, **options):
        from audit.log import record

        account = Account.objects.filter(
            mobile=normalize_mobile(mobile), role=Account.Role.ADMIN
        ).first()
        if account is None:
            raise CommandError("No admin with that number.")
        if (
            access != "full"
            and account.admin_access == "full"
            and account.status == Account.Status.ACTIVE
            and not Account.objects.filter(
                role=Account.Role.ADMIN,
                admin_access="full",
                status=Account.Status.ACTIVE,
            )
            .exclude(pk=account.pk)
            .exists()
        ):
            raise CommandError("At least one admin must keep Full access.")
        before = account.admin_access
        account.admin_access = access
        account.save(update_fields=["admin_access"])
        record(
            who=None,
            what="admin.access_changed",
            target=account.user,
            before={"admin_access": before},
            after={"admin_access": access},
        )
        self.stdout.write(f"{account.mobile} now has {access} access.")
