"""Admin recovery codes and authenticator security (A2).

Ten one-time recovery codes are made when the authenticator is confirmed
and shown once; only an HMAC of each is kept. A code signs the admin in
(after the password) in place of the authenticator code, once. From the
security page a verified admin can make new codes (the old ones stop
working) and move to a new authenticator app; both need the current code.
A lost everything is still `manage.py reset_admin_mfa` (decision 0001).
"""

from __future__ import annotations

import hashlib
import hmac
import secrets

from django.conf import settings
from django.contrib.auth import login
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from audit.log import record
from audit.models import AuditLog

from .admin_auth import (
    PENDING,
    VERIFIED,
    AdminSignInError,
    _attempts_key,
    _check_not_blocked,
    _failed,
)
from .models import Account, AdminAuthenticator, AdminRecoveryCode
from .totp import matching_step, new_secret, otpauth_url

CODE_COUNT = 10
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"  # no 0/o, 1/l/i
LOW = 3


def _hash(user_id: int, code: str) -> str:
    key = settings.SECRET_KEY.encode()
    clean = code.strip().lower().replace(" ", "")
    return hmac.new(
        key, f"recovery:{user_id}:{clean}".encode(), hashlib.sha256
    ).hexdigest()


def _new_code() -> str:
    raw = "".join(secrets.choice(ALPHABET) for _ in range(8))
    return f"{raw[:4]}-{raw[4:]}"


@transaction.atomic
def new_codes(user) -> list[str]:
    """Replace the admin's recovery codes; returns them (shown once)."""
    AdminRecoveryCode.objects.filter(user=user).delete()
    codes = [_new_code() for _ in range(CODE_COUNT)]
    AdminRecoveryCode.objects.bulk_create(
        AdminRecoveryCode(user=user, code_hash=_hash(user.pk, code)) for code in codes
    )
    return codes


def codes_left(user) -> int:
    return AdminRecoveryCode.objects.filter(user=user, used_at__isnull=True).count()


def sign_in_with_recovery(request, code: str) -> Account:
    """After the password step, an unused recovery code signs the admin in."""
    user_id = request.session.get(PENDING)
    account = (
        Account.objects.select_related("user").filter(user_id=user_id).first()
        if user_id
        else None
    )
    if account is None:
        raise AdminSignInError(
            "no_password_step", "Sign in with your number and password first."
        )
    _check_not_blocked(account.mobile)
    with transaction.atomic():
        match = (
            AdminRecoveryCode.objects.select_for_update()
            .filter(user=account.user, used_at__isnull=True)
            .filter(code_hash=_hash(account.user.pk, code))
            .first()
        )
        if match is not None:
            match.used_at = timezone.now()
            match.save(update_fields=["used_at"])
    if match is None:
        # UI10-2: recorded outside the transaction so the failure is kept.
        _failed(account.mobile)
        from .admin_sessions import attempt

        attempt(
            request,
            account.mobile,
            ok=False,
            reason="Wrong recovery code",
            user=account.user,
        )
        raise AdminSignInError(
            "bad_code", "That recovery code is not right or was used."
        )
    cache.delete(_attempts_key(account.mobile))
    login(request, account.user, backend="django.contrib.auth.backends.ModelBackend")
    request.session.pop(PENDING, None)
    request.session[VERIFIED] = account.user.pk
    from .admin_sessions import started

    started(request, account.user)
    record(who=account.user, what="admin.recovery_code_used", target=account)
    record(
        who=account.user,
        what="admin.signed_in",
        target=account,
        after={"how": "recovery"},
    )
    return account


def _check_current_code(user, code: str) -> AdminAuthenticator:
    authenticator = AdminAuthenticator.objects.get(user=user)
    step = matching_step(authenticator.secret, code, after=authenticator.last_step)
    if step is None:
        raise AdminSignInError("bad_code", "That code is not right. Try the new one.")
    authenticator.last_step = step
    authenticator.save(update_fields=["last_step"])
    return authenticator


def regenerate(user, code: str) -> list[str]:
    _check_current_code(user, code)
    codes = new_codes(user)
    record(who=user, what="admin.recovery_codes_regenerated", target=user.account)
    return codes


def start_new_authenticator(user, code: str) -> tuple[str, str]:
    """The current code allows a new app; returns its secret and link."""
    authenticator = _check_current_code(user, code)
    authenticator.pending_secret = new_secret()
    authenticator.save(update_fields=["pending_secret"])
    return authenticator.pending_secret, otpauth_url(
        authenticator.pending_secret, user.account.mobile
    )


def confirm_new_authenticator(user, code: str) -> None:
    authenticator = AdminAuthenticator.objects.get(user=user)
    if not authenticator.pending_secret:
        raise AdminSignInError("no_pending", "Start setting up the new app first.")
    step = matching_step(authenticator.pending_secret, code, after=0)
    if step is None:
        raise AdminSignInError("bad_code", "That code from the new app is not right.")
    authenticator.secret = authenticator.pending_secret
    authenticator.pending_secret = ""
    authenticator.last_step = step
    authenticator.confirmed_at = timezone.now()
    authenticator.save(
        update_fields=["secret", "pending_secret", "last_step", "confirmed_at"]
    )
    record(who=user, what="admin.mfa_replaced", target=user.account)


def security_summary(user) -> dict:
    authenticator = AdminAuthenticator.objects.filter(user=user).first()
    sign_ins = AuditLog.objects.filter(
        what="admin.signed_in",
        target_type="accounts.account",
        target_id=str(user.account.pk),
    ).order_by("-pk")[:10]
    return {
        "recovery_codes_left": codes_left(user),
        "authenticator_since": authenticator.confirmed_at if authenticator else None,
        "recent_sign_ins": [
            {
                "when": entry.when,
                "how": (entry.after or {}).get("how", "authenticator"),
            }
            for entry in sign_ins
        ],
    }
