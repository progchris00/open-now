"""Give a mobile number an admin account (the pilot's first admins).

    python manage.py make_admin 09171234567

Admins sign in with a password and an authenticator app (S2-01.1): set
the password with `python manage.py changepassword <number>`; the first
sign-in at /admin/login then sets up the authenticator. Every change is
audited.
"""

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from accounts.models import Account
from accounts.phone import InvalidMobile, normalize_mobile
from audit.log import record


class Command(BaseCommand):
    help = "Make the account of a PH mobile number an admin."

    def add_arguments(self, parser):
        parser.add_argument("mobile")

    def handle(self, *args, mobile: str, **options):
        try:
            number = normalize_mobile(mobile)
        except InvalidMobile as error:
            raise CommandError(str(error)) from error

        account = Account.objects.select_related("user").filter(mobile=number).first()
        if account is None:
            user = get_user_model().objects.create_user(username=number)
            user.set_unusable_password()
            user.save(update_fields=["password"])
            account = Account.objects.create(user=user, mobile=number)
        before = account.role
        if before != Account.Role.ADMIN:
            # UI33-1: a new admin starts as Viewer; a Full admin then picks
            # their role. The first active admin is Full, so someone can.
            has_full = (
                Account.objects.filter(
                    role=Account.Role.ADMIN,
                    admin_access="full",
                    status=Account.Status.ACTIVE,
                )
                .exclude(pk=account.pk)
                .exists()
            )
            account.admin_access = "viewer" if has_full else "full"
        account.role = Account.Role.ADMIN
        account.save(update_fields=["role", "admin_access"])
        record(
            who=None,
            what="account.made_admin",
            target=account,
            before={"role": before},
            after={"role": account.role},
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"{number} is now an admin ({account.admin_access}). Change the "
                "role in Security > Admin team or with set_admin_access."
            )
        )
        self.stdout.write(
            f"Set their password with: python manage.py changepassword "
            f"{account.user.get_username()}"
        )
