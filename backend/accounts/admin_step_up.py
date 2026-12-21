"""UI36-1: risky admin actions need the authenticator code again (step-up).

Signing in isn't enough for the actions in roles.STEP_UP_VIEWS: the session
must have passed a fresh code (or a recovery code) in the last 10 minutes,
so a laptop left signed in can't change roles, admins, settings or money.
Follows ADMIN_MFA_REQUIRED, like two-step sign-in itself. The window is set
here in code on purpose: it can't be switched off from the app.
"""

from __future__ import annotations

import re

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from audit.log import record

from .admin_auth import AdminSignInError, _attempts_key, _check_not_blocked, _failed
from .models import Account, AdminAuthenticator, AdminRecoveryCode
from .totp import matching_step

STEP_UP_AT = "admin_step_up_at"
WINDOW_SECONDS = 10 * 60

_SIX_DIGITS = re.compile(r"^\d{6}$")


def is_fresh(request) -> bool:
    if not settings.ADMIN_MFA_REQUIRED:
        return True
    session = getattr(request, "session", None)
    at = session.get(STEP_UP_AT) if session is not None else None
    return bool(at) and timezone.now().timestamp() - float(at) < WINDOW_SECONDS


def _authenticator_ok(user, code: str) -> bool:
    with transaction.atomic():
        authenticator = (
            AdminAuthenticator.objects.select_for_update()
            .filter(user=user, confirmed_at__isnull=False)
            .first()
        )
        if authenticator is None:
            return False
        step = matching_step(authenticator.secret, code, after=authenticator.last_step)
        if step is None:
            return False
        authenticator.last_step = step
        authenticator.save(update_fields=["last_step"])
        return True


def _recovery_ok(user, code: str) -> bool:
    from .admin_recovery import _hash

    with transaction.atomic():
        match = (
            AdminRecoveryCode.objects.select_for_update()
            .filter(user=user, used_at__isnull=True, code_hash=_hash(user.pk, code))
            .first()
        )
        if match is None:
            return False
        match.used_at = timezone.now()
        match.save(update_fields=["used_at"])
    return True


def step_up(request, code: str) -> None:
    """Open the 10-minute window, or raise AdminSignInError (bad_code, blocked).
    Wrong codes count toward the same block as signing in."""
    user = request.user
    account = Account.objects.filter(user=user).first()
    mobile = account.mobile if account else f"user-{user.pk}"
    _check_not_blocked(mobile)
    code = (code or "").strip()
    used_recovery = False
    if _SIX_DIGITS.match(code):
        ok = _authenticator_ok(user, code)
    else:
        ok = _recovery_ok(user, code.lower())
        used_recovery = ok
    if not ok:
        _failed(mobile)
        raise AdminSignInError("bad_code", "That code is not right. Try the new one.")
    cache.delete(_attempts_key(mobile))
    request.session[STEP_UP_AT] = timezone.now().timestamp()
    if used_recovery:
        record(who=user, what="admin.recovery_code_used", target=account)
    record(
        who=user,
        what="admin.step_up",
        target=account,
        after={"how": "recovery" if used_recovery else "authenticator"},
    )
