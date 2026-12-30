"""Phone code sign-in rules (S1-10.1).

request_code() sends a 6-digit code; verify_code() checks it and returns the
account to sign in. The view only parses the request and starts the session.
Every limit comes from admin settings:

    otp_expiry_minutes   how long a code works
    otp_resend_seconds   how long before another code can be sent
    otp_max_attempts     wrong codes allowed ...
    otp_block_minutes    ... within this window before the number is blocked
    session_days         how long a sign-in lasts (used by the view)
"""

from __future__ import annotations

import hashlib
import hmac
import math
import secrets
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone

from audit.log import record
from settings_store.cache import get_setting

from .models import Account, PhoneCode, PhoneCodeAttempt
from .phone import normalize_mobile

LOGIN_CODE_TEMPLATE = "login_code"


def make_support_token(account) -> str:
    from .locked_support import make_token

    return make_token(account)


def seconds_left(until, now) -> int:
    """UI70: whole seconds until `until`, rounded up, at least 1."""
    return max(1, math.ceil((until - now).total_seconds()))


def wait_message(seconds: int) -> str:
    """UI70: "Wait 42 seconds before asking again." (1 second, singular)."""
    unit = "second" if seconds == 1 else "seconds"
    return f"Wait {seconds} {unit} before asking again."


class SignInError(Exception):
    """A refused request. code is one of:

    resend_too_soon    a code was sent less than otp_resend_seconds ago
    too_many_attempts  the number is blocked after too many wrong codes
    invalid_code       wrong, used or expired code
    account_disabled   the account exists but may not sign in
    """

    def __init__(
        self,
        code: str,
        message: str,
        reason: str = "",
        support_token: str = "",
        retry_in: int = 0,
    ) -> None:
        super().__init__(message)
        self.code = code
        # UI70: for resend_too_soon, the seconds left before a new code.
        self.retry_in = retry_in
        # UI56: for account_disabled, the admin's reason.
        self.reason = reason
        # UI57: and a short-lived token for customer service.
        self.support_token = support_token


@dataclass(frozen=True)
class CodeSent:
    expires_in_seconds: int
    resend_in_seconds: int


def _hash(mobile: str, code: str) -> str:
    key = settings.SECRET_KEY.encode()
    return hmac.new(key, f"{mobile}:{code}".encode(), hashlib.sha256).hexdigest()


def _blocked(mobile: str) -> bool:
    window = timezone.now() - timedelta(minutes=int(get_setting("otp_block_minutes")))
    wrong = PhoneCodeAttempt.objects.filter(mobile=mobile, created_at__gte=window)
    return wrong.count() >= int(get_setting("otp_max_attempts"))


def queue_sms(*, to: str, code: str, message: str, event_key: str) -> None:
    """Hand the text to the SMS worker once the code is committed."""
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key,
            to=to,
            template=LOGIN_CODE_TEMPLATE,
            message=message,
        ),
        robust=True,
    )


def request_code(raw_mobile: str) -> CodeSent:
    mobile = normalize_mobile(raw_mobile)
    if _blocked(mobile):
        raise SignInError("too_many_attempts", "Too many wrong codes. Try again later.")

    now = timezone.now()
    resend = int(get_setting("otp_resend_seconds"))
    latest = PhoneCode.objects.filter(mobile=mobile).first()
    if latest is not None and now < latest.created_at + timedelta(seconds=resend):
        left = seconds_left(latest.created_at + timedelta(seconds=resend), now)
        raise SignInError("resend_too_soon", wait_message(left), retry_in=left)

    expiry_minutes = int(get_setting("otp_expiry_minutes"))
    code = f"{secrets.randbelow(10**6):06d}"
    phone_code = PhoneCode.objects.create(
        mobile=mobile,
        code_hash=_hash(mobile, code),
        created_at=now,
        expires_at=now + timedelta(minutes=expiry_minutes),
    )
    queue_sms(
        to=mobile,
        code=code,
        message=(
            f"Your Openow code is {code}. It expires in {expiry_minutes} minutes. "
            "Never share it with anyone."
        ),
        event_key=f"login_code:{phone_code.pk}",
    )
    return CodeSent(expires_in_seconds=expiry_minutes * 60, resend_in_seconds=resend)


def verify_code(raw_mobile: str, code: str) -> Account:
    mobile = normalize_mobile(raw_mobile)
    if _blocked(mobile):
        raise SignInError("too_many_attempts", "Too many wrong codes. Try again later.")

    with transaction.atomic():
        account = _use_code(mobile, code)
    if account is None:
        # Outside the transaction above, so the wrong attempt is kept.
        PhoneCodeAttempt.objects.create(mobile=mobile)
        raise SignInError("invalid_code", "That code is wrong or has expired.")
    if account.status == Account.Status.DISABLED:
        raise SignInError(
            "account_disabled",
            "This account can no longer sign in.",
            account.disabled_reason,
            make_support_token(account),
        )
    return account


def spend_code(mobile: str, code: str) -> bool:
    """Spend the newest unused code of the number if it matches (C7 reuses
    this to prove a new number). Call inside a transaction."""
    now = timezone.now()
    phone_code = (
        PhoneCode.objects.select_for_update()
        .filter(mobile=mobile, used_at__isnull=True, expires_at__gt=now)
        .first()
    )
    if phone_code is None or not hmac.compare_digest(
        phone_code.code_hash, _hash(mobile, code)
    ):
        return False
    phone_code.used_at = now
    phone_code.save(update_fields=["used_at"])
    return True


def _use_code(mobile: str, code: str) -> Account | None:
    """Spend the code and return the account it signs in, or None if wrong."""
    now = timezone.now()
    if not spend_code(mobile, code):
        return None
    account = _account_for(mobile)
    if account.status != Account.Status.DISABLED:
        account.verified_at = now
        account.save(update_fields=["verified_at"])
        record(who=account.user, what="account.signed_in", target=account)
    return account


def _account_for(mobile: str) -> Account:
    account = Account.objects.select_related("user").filter(mobile=mobile).first()
    if account is not None:
        return account

    user = get_user_model().objects.create_user(username=mobile)
    user.set_unusable_password()
    user.save(update_fields=["password"])
    account = Account.objects.create(user=user, mobile=mobile)
    record(
        who=user,
        what="account.created",
        target=account,
        after={"role": account.role},
    )
    return account
