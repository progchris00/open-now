"""UI10-7: make an admin an owner (or stop being one).

    python manage.py make_owner 09171234567
    python manage.py make_owner 09171234567 --remove

Owners can reset another admin's authenticator from the Security page.
There must always be at least one owner once one exists.
"""

from django.core.management.base import BaseCommand, CommandError

from accounts.models import Account
from accounts.phone import InvalidMobile, normalize_mobile
from audit.log import record


class Command(BaseCommand):
    help = "Make an admin an owner, or remove the owner role with --remove."

    def add_arguments(self, parser):
        parser.add_argument("mobile")
        parser.add_argument("--remove", action="store_true")

    def handle(self, *args, mobile: str, remove: bool = False, **options):
        try:
            number = normalize_mobile(mobile)
        except InvalidMobile as error:
            raise CommandError(str(error)) from error
        account = Account.objects.filter(mobile=number).first()
        if account is None or account.role != Account.Role.ADMIN:
            raise CommandError(f"{number} is not an admin.")
        if remove:
            if account.is_owner and Account.objects.filter(is_owner=True).count() <= 1:
                raise CommandError(
                    "This is the only owner. Make someone else an owner first."
                )
            account.is_owner = False
        else:
            account.is_owner = True
        account.save(update_fields=["is_owner"])
        record(
            who=None,
            what="admin.owner_changed",
            target=account,
            after={"is_owner": account.is_owner},
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"{number} is "
                + ("an owner." if account.is_owner else "no longer an owner.")
            )
        )
