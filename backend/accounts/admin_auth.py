"""Admin sign-in: a password, then an authenticator code (S2-01.1).

1. start_login(request, mobile, password): checks an admin account's
   password and remembers it in the session as waiting for its code. With
   no confirmed authenticator yet, it returns a secret to add (enrol).
2. verify_code(request, code): the authenticator code signs the admin in
   and marks the session as verified; the first good code confirms
   enrolment. A code is never accepted twice.

Admin APIs check is_verified(request) (accounts.permissions.IsAdmin), so a
phone-code sign-in never grants admin powers. Failures share the sign-in
limits: otp_max_attempts, then blocked for otp_block_minutes.

Built without django-allauth on purpose: docs/decisions/0001. A lost
authenticator is reset with `manage.py reset_admin_mfa <number>`.
"""

from __future__ import annotations

from dataclasses import dataclass

from django.conf import settings
from django.contrib.auth import login
from django.core.cache import cache
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from .models import Account, AdminAuthenticator
from .totp import matching_step, new_secret, otpauth_url

PENDING = "admin_mfa_pending"
VERIFIED = "admin_mfa_verified"
REFUSED = "Wrong number or password."


class AdminSignInError(Exception):
    """code: refused | blocked | no_password_step | bad_code"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class LoginStep:
    next: str  # "code" or "enrol"
    secret: str = ""
    otpauth_url: str = ""


def _attempts_key(mobile: str) -> str:
    return f"admin-sign-in:{mobile}"


def _check_not_blocked(mobile: str) -> None:
    if cache.get(_attempts_key(mobile), 0) >= int(get_setting("otp_max_attempts")):
        raise AdminSignInError(
            "blocked", "Too many tries. Wait a few minutes and try again."
        )


def _failed(mobile: str) -> None:
    key = _attempts_key(mobile)
    timeout = int(get_setting("otp_block_minutes")) * 60
    cache.add(key, 0, timeout)
    try:
        cache.incr(key)
    except ValueError:
        cache.set(key, 1, timeout)


def start_login(request, mobile: str, password: str) -> LoginStep:
    _check_not_blocked(mobile)
    account = (
        Account.objects.select_related("user")
        .filter(mobile=mobile, role=Account.Role.ADMIN, status=Account.Status.ACTIVE)
        .first()
    )
    if account is None or not account.user.check_password(password):
        _failed(mobile)
        from .admin_sessions import attempt

        attempt(request, mobile, ok=False, reason="Wrong password")
        raise AdminSignInError("refused", REFUSED)

    authenticator, _ = AdminAuthenticator.objects.get_or_create(
        user=account.user, defaults={"secret": new_secret()}
    )
    request.session[PENDING] = account.user.pk
    request.session.pop(VERIFIED, None)
    if authenticator.confirmed_at is not None:
        return LoginStep(next="code")
    return LoginStep(
        next="enrol",
        secret=authenticator.secret,
        otpauth_url=otpauth_url(authenticator.secret, mobile),
    )


def verify_code(request, code: str) -> Account:
    user_id = request.session.get(PENDING)
    authenticator = (
        AdminAuthenticator.objects.select_related("user__account")
        .filter(user_id=user_id)
        .first()
        if user_id
        else None
    )
    if authenticator is None:
        raise AdminSignInError(
            "no_password_step", "Sign in with your number and password first."
        )
    account = authenticator.user.account
    _check_not_blocked(account.mobile)

    step = matching_step(authenticator.secret, code, after=authenticator.last_step)
    if step is None:
        _failed(account.mobile)
        from .admin_sessions import attempt

        attempt(
            request,
            account.mobile,
            ok=False,
            reason="Wrong authenticator code",
            user=authenticator.user,
        )
        raise AdminSignInError("bad_code", "That code is not right. Try the new one.")

    enrolled = authenticator.confirmed_at is None
    authenticator.last_step = step
    authenticator.confirmed_at = authenticator.confirmed_at or timezone.now()
    authenticator.save(update_fields=["last_step", "confirmed_at"])
    cache.delete(_attempts_key(account.mobile))

    login(
        request, authenticator.user, backend="django.contrib.auth.backends.ModelBackend"
    )
    request.session.pop(PENDING, None)
    request.session[VERIFIED] = authenticator.user.pk
    from .admin_sessions import started

    started(request, authenticator.user)
    if enrolled:
        record(who=authenticator.user, what="admin.mfa_enrolled", target=account)
        # A2: ten one-time recovery codes, shown once with this answer.
        from .admin_recovery import new_codes

        account.new_recovery_codes = new_codes(authenticator.user)
    record(
        who=authenticator.user,
        what="admin.signed_in",
        target=account,
        after={"how": "authenticator"},
    )
    return account


def is_verified(request) -> bool:
    if not settings.ADMIN_MFA_REQUIRED:
        return True
    session = getattr(request, "session", None)
    return session is not None and session.get(VERIFIED) == request.user.pk
