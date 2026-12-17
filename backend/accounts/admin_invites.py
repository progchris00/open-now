"""UI34-2: adding admins from the app.

A Full admin adds someone (name, mobile, role). They get a one-time setup
link by text to set a password; their first sign-in then sets up the
authenticator as before. See accounts.models.AdminInvite.
"""

from __future__ import annotations

import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone

from audit.log import record

from .models import Account, AdminInvite

LINK_HOURS = 24
INVITES_PER_HOUR = 10
SETUP_TRIES = 10
SETUP_WINDOW = 15 * 60


class SetupError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code
        self.message = message


def over_limit(key: str, limit: int, seconds: int) -> bool:
    """Count one try under `key`; True once there have been more than `limit`."""
    cache.add(key, 0, seconds)
    try:
        count = cache.incr(key)
    except ValueError:
        cache.set(key, 1, seconds)
        count = 1
    return count > limit


def _hash(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def new_link(account: Account, by) -> str:
    """A fresh setup link; any older unused link for this admin stops working."""
    AdminInvite.objects.filter(account=account, used_at__isnull=True).delete()
    raw = secrets.token_urlsafe(32)
    AdminInvite.objects.create(
        account=account,
        token_hash=_hash(raw),
        expires_at=timezone.now() + timedelta(hours=LINK_HOURS),
        created_by=by if getattr(by, "pk", None) else None,
    )
    return f"{settings.SITE_URL}/admin/setup?token={raw}"


def use_link(raw: str, password: str) -> Account:
    expired = SetupError(
        "link_expired",
        "This link has expired or was already used. "
        "Ask a Full admin to send a new one.",
    )
    with transaction.atomic():
        invite = (
            AdminInvite.objects.select_for_update()
            .select_related("account__user")
            .filter(
                token_hash=_hash(raw or ""),
                used_at__isnull=True,
                expires_at__gt=timezone.now(),
            )
            .first()
        )
        if invite is None:
            raise expired
        account = invite.account
        if (
            account.role != Account.Role.ADMIN
            or account.status != Account.Status.ACTIVE
        ):
            raise expired
        user = account.user
        try:
            validate_password(password, user)
        except DjangoValidationError as error:
            raise SetupError("weak_password", " ".join(error.messages)) from error
        if len(password) < 12:
            raise SetupError("weak_password", "Use at least 12 characters.")
        user.set_password(password)
        user.save(update_fields=["password"])
        invite.used_at = timezone.now()
        invite.save(update_fields=["used_at"])
        record(who=user, what="admin.setup_done", target=account)
    return account
