"""Ready admin accounts for the end-to-end tests (UI36-7).

- `e2e_admin prepare <session key> --role R --password P`: the seeded admin
  (from e2e_seed) gets role R, password P and a confirmed authenticator with
  a new key. Prints {"secret", "mobile", "account_id"} so the test can type
  the codes an authenticator app would show.
- `e2e_admin setup_link <mobile>`: a test admin who hasn't set up gets a new
  setup link, exactly like Resend setup link (it's texted too), and the link
  is printed so the test can open what the new admin would read.

It refuses unless DJANGO_DEBUG is on or E2E_SEED_ALLOWED=true (like
e2e_seed), and only for test numbers (+63999...), so it never touches a
real admin.
"""

from __future__ import annotations

import json

from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from core.management.commands.e2e_seed import allowed
from core.test_numbers import TEST_PREFIX

ROLES = ["full", "support", "finance", "operations", "onboarding", "trust", "viewer"]


class Command(BaseCommand):
    help = "Ready test admin accounts for end-to-end tests (test numbers only)."

    def add_arguments(self, parser) -> None:
        sub = parser.add_subparsers(dest="action", required=True)
        prepare = sub.add_parser("prepare")
        prepare.add_argument("session")
        prepare.add_argument("--role", default="full", choices=ROLES)
        prepare.add_argument("--password", default="")
        link = sub.add_parser("setup_link")
        link.add_argument("mobile")

    def handle(self, *args, action: str, **options) -> None:
        if not allowed():
            raise CommandError(
                "e2e_admin runs only with DJANGO_DEBUG=true or E2E_SEED_ALLOWED=true."
            )
        if action == "prepare":
            self._prepare(options["session"], options["role"], options["password"])
        else:
            self._setup_link(options["mobile"])

    def _test_admin(self, **lookup):
        from accounts.models import Account

        account = Account.objects.select_related("user").filter(**lookup).first()
        if account is None or account.role != Account.Role.ADMIN:
            raise CommandError("No such admin.")
        if not account.mobile.startswith(TEST_PREFIX):
            raise CommandError("Only test numbers.")
        return account

    def _prepare(self, session: str, role: str, password: str) -> None:
        from django.contrib.sessions.models import Session

        from accounts.models import AdminAuthenticator
        from accounts.totp import new_secret

        row = Session.objects.filter(session_key=session).first()
        user_id = row.get_decoded().get("_auth_user_id") if row else None
        if not user_id:
            raise CommandError("No such session.")
        account = self._test_admin(user_id=user_id)
        account.admin_access = role
        account.save(update_fields=["admin_access"])
        if password:
            from django.contrib.auth import HASH_SESSION_KEY
            from django.contrib.sessions.backends.db import SessionStore

            account.user.set_password(password)
            account.user.save(update_fields=["password"])
            # A new password signs other sessions out; keep the seeded one.
            store = SessionStore(session_key=session)
            store[HASH_SESSION_KEY] = account.user.get_session_auth_hash()
            store.save()
        from accounts.admin_recovery import new_codes

        # Like a real admin: a full set of recovery codes, so sign-in doesn't
        # stop to warn that none are left.
        new_codes(account.user)
        secret = new_secret()
        AdminAuthenticator.objects.update_or_create(
            user=account.user,
            defaults={"secret": secret, "confirmed_at": timezone.now(), "last_step": 0},
        )
        self.stdout.write(
            json.dumps(
                {"secret": secret, "mobile": account.mobile, "account_id": account.pk}
            )
        )

    def _setup_link(self, mobile: str) -> None:
        from accounts.admin_alerts import admin_invited
        from accounts.admin_invites import new_link

        account = self._test_admin(mobile=mobile)
        if account.user.has_usable_password():
            raise CommandError("That admin has already set up.")
        url = new_link(account, None)
        admin_invited(account.mobile, url, account.admin_access)
        self.stdout.write(url)
