"""Reset an admin's authenticator after a lost or replaced phone (audit R4).

    python manage.py reset_admin_mfa 09171234567

Removes the admin's authenticator, so their next sign-in at /admin/login
(password first) shows a new setup key, and ends all of their sessions.
Audited as admin.mfa_reset. Run it on the server after confirming the
person's identity another way (call them, or in person).
"""

from django.contrib.sessions.models import Session
from django.core.management.base import BaseCommand, CommandError

from accounts.models import Account, AdminAuthenticator
from accounts.phone import InvalidMobile, normalize_mobile
from audit.log import record


def end_sessions(user_id: int) -> int:
    """Delete every session signed in as this user. Returns how many."""
    ended = 0
    for session in Session.objects.iterator():
        if session.get_decoded().get("_auth_user_id") == str(user_id):
            session.delete()
            ended += 1
    return ended


class Command(BaseCommand):
    help = "Remove an admin's authenticator so they can set up a new one."

    def add_arguments(self, parser):
        parser.add_argument("mobile")

    def handle(self, *args, mobile: str, **options):
        try:
            number = normalize_mobile(mobile)
        except InvalidMobile as error:
            raise CommandError(str(error)) from error

        account = Account.objects.select_related("user").filter(mobile=number).first()
        if account is None:
            raise CommandError(f"No account with the number {number}.")
        if account.role != Account.Role.ADMIN:
            raise CommandError(f"{number} is not an admin.")

        removed, _ = AdminAuthenticator.objects.filter(user=account.user).delete()
        ended = end_sessions(account.user.pk)
        record(
            who=None,
            what="admin.mfa_reset",
            target=account,
            after={"authenticator_removed": bool(removed), "sessions_ended": ended},
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"{number} can now sign in with their password and set up a new "
                f"authenticator. {ended} session(s) ended."
            )
        )
