"""UI34-2 / UI35: adding admins from the app.

A Full admin adds someone (name, mobile, role) after a confirm. Only the new
admin's phone gets the one-time setup link. On that page, in one sitting,
they set up the authenticator app (start, confirm_app), then a password
(use_link); then they're signed in with two-step done and shown recovery
codes once. See accounts.models.AdminInvite.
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


def _open_invite(raw: str, *, lock: bool = False) -> AdminInvite:
    """The invite behind a link that still works, or link_expired."""
    rows = AdminInvite.objects.select_related("account__user")
    if lock:
        rows = rows.select_for_update()
    invite = rows.filter(
        token_hash=_hash(raw or ""),
        used_at__isnull=True,
        expires_at__gt=timezone.now(),
    ).first()
    if invite is None or (
        invite.account.role != Account.Role.ADMIN
        or invite.account.status != Account.Status.ACTIVE
    ):
        raise SetupError(
            "link_expired",
            "This link has expired or was already used. "
            "Ask a Full admin to send a new one.",
        )
    return invite


def start(raw: str) -> dict:
    """UI35 step 1: who this is, and the authenticator to add (made once and
    reused on a reload). Once confirmed, the secret is no longer sent."""
    from .models import AdminAuthenticator
    from .roles import LABELS
    from .totp import new_secret, otpauth_url

    account = _open_invite(raw).account
    authenticator, _ = AdminAuthenticator.objects.get_or_create(
        user=account.user, defaults={"secret": new_secret()}
    )
    answer = {
        "name": account.name or "",
        "role": account.admin_access,
        "role_label": LABELS.get(account.admin_access, account.admin_access),
        "step": "password" if authenticator.confirmed_at else "authenticator",
    }
    if not authenticator.confirmed_at:
        answer["secret"] = authenticator.secret
        answer["otpauth_url"] = otpauth_url(authenticator.secret, account.mobile)
    return answer


def confirm_app(raw: str, code: str) -> None:
    """UI35 step 1, done: a code from the app confirms the authenticator now,
    so a slow password step can't make the code go stale."""
    from .models import AdminAuthenticator
    from .totp import matching_step

    with transaction.atomic():
        account = _open_invite(raw, lock=True).account
        authenticator = (
            AdminAuthenticator.objects.select_for_update()
            .filter(user=account.user)
            .first()
        )
        if authenticator is None:
            raise SetupError("start_first", "Open the setup link again.")
        if authenticator.confirmed_at:
            return
        step = matching_step(authenticator.secret, code, after=authenticator.last_step)
        if step is None:
            raise SetupError("bad_code", "That code is not right. Try the new one.")
        authenticator.last_step = step
        authenticator.confirmed_at = timezone.now()
        authenticator.save(update_fields=["last_step", "confirmed_at"])
        record(who=account.user, what="admin.mfa_enrolled", target=account)


def use_link(raw: str, password: str) -> Account:
    """UI35 step 2: the password. Needs the authenticator confirmed first."""
    from .models import AdminAuthenticator

    with transaction.atomic():
        invite = _open_invite(raw, lock=True)
        account = invite.account
        user = account.user
        if not AdminAuthenticator.objects.filter(
            user=user, confirmed_at__isnull=False
        ).exists():
            raise SetupError(
                "authenticator_first", "Set up the authenticator app first."
            )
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


# UI36-4: an admin added in the app who hasn't set up after this many days
# is switched off by the daily job.
UNSET_DAYS = 7


def link_expires(account_ids) -> dict:
    """Account id -> when its open setup link expires (unused links only)."""
    rows = AdminInvite.objects.filter(
        account_id__in=list(account_ids), used_at__isnull=True
    ).values_list("account_id", "expires_at")
    return {account_id: expires for account_id, expires in rows}


def switch_off_unset() -> int:
    """UI36-4: switch off admins added in the app (they have a setup link)
    who still haven't set up UNSET_DAYS after being added; tell every active
    Full admin. Admins with a password (set up, or made with make_admin) are
    never touched. Returns how many were switched off."""
    from datetime import timedelta

    from notifications.services import notify

    from .management.commands.reset_admin_mfa import end_sessions
    from .models import AdminSession

    cutoff = timezone.now() - timedelta(days=UNSET_DAYS)
    stale = (
        Account.objects.select_related("user")
        .filter(
            role=Account.Role.ADMIN,
            status=Account.Status.ACTIVE,
            created_at__lt=cutoff,
            admin_invites__isnull=False,
        )
        .distinct()
    )
    done = []
    for account in stale:
        user = account.user
        if user.has_usable_password():
            continue
        with transaction.atomic():
            account.status = Account.Status.DISABLED
            account.save(update_fields=["status"])
            user.is_active = False
            user.save(update_fields=["is_active"])
            AdminInvite.objects.filter(account=account, used_at__isnull=True).delete()
            end_sessions(user.pk)
            AdminSession.objects.filter(user=user).delete()
            record(
                who=None,
                what="admin.auto_switched_off",
                target=account,
                before={"status": "active"},
                after={"status": "disabled", "why": f"not set up in {UNSET_DAYS} days"},
            )
        done.append(account)
    if done:
        fulls = Account.objects.select_related("user").filter(
            role=Account.Role.ADMIN,
            admin_access="full",
            status=Account.Status.ACTIVE,
        )
        for account in done:
            who = account.name or account.mobile
            for full in fulls:
                notify(
                    full.user,
                    kind="admin_auto_switched_off",
                    title=f"{who} was switched off"[:120],
                    body=(
                        f"{who} didn't set up their admin account within "
                        f"{UNSET_DAYS} days. Switch them on in Admin team to "
                        "send a new setup link."
                    ),
                    link="/admin/team?all=1",
                    event_key=f"admin-auto-off:{account.pk}:{full.pk}",
                )
    return len(done)
