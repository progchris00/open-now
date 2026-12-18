"""UI8-8: security texts for admins.

- A sign-in from a device (browser on a system) this admin never used
  before: "new sign-in" text. The very first device is not "new".
- The 5th failed sign-in try within 15 minutes: one "failed tries" text.
- The sign-in number changed: the OLD number is always told.

Each admin can switch the first two off (on by default). Texts go through
the SMS worker after the database commit, one per event key.
"""

from __future__ import annotations

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from .models import AdminPreference, AdminSignInAttempt

DEFAULTS = {"new_device": True, "failed_tries": True}
FAILED_LIMIT = 5
FAILED_WINDOW = timedelta(minutes=15)
TEMPLATE = "admin_security_alert"


def _text(*, to: str, message: str, event_key: str) -> None:
    from sms.tasks import send_sms

    transaction.on_commit(
        lambda: send_sms.delay(
            event_key=event_key, to=to, template=TEMPLATE, message=message
        ),
        robust=True,
    )


def _defaults(user) -> dict:
    # UI36-8: the weekly summary is on for owners, off for everyone else.
    account = getattr(user, "account", None)
    return {**DEFAULTS, "weekly_summary": bool(getattr(account, "is_owner", False))}


def alerts_for(user) -> dict:
    pref = AdminPreference.objects.filter(user=user).first()
    saved = (pref.dashboard if pref else {}).get("alerts") or {}
    return {
        key: bool(saved.get(key, default)) for key, default in _defaults(user).items()
    }


def save_alerts(user, values: dict) -> dict:
    """Keys not sent (an older screen) keep their current value."""
    current = alerts_for(user)
    pref, _ = AdminPreference.objects.get_or_create(user=user)
    pref.dashboard = {
        **pref.dashboard,
        "alerts": {k: bool(values.get(k, current[k])) for k in current},
    }
    pref.save(update_fields=["dashboard", "updated_at"])
    return alerts_for(user)


def _clock(moment) -> str:
    return timezone.localtime(moment).strftime("%b %d, %I:%M %p").replace(" 0", " ")


def after_sign_in(user, attempt: AdminSignInAttempt) -> None:
    from .admin_sessions import device

    if not alerts_for(user)["new_device"]:
        return
    name = device(attempt.user_agent)
    earlier = AdminSignInAttempt.objects.filter(mobile=attempt.mobile, ok=True).exclude(
        pk=attempt.pk
    )
    if not earlier.exists():
        return
    if any(
        device(a) == name for a in earlier.values_list("user_agent", flat=True)[:200]
    ):
        return
    _text(
        to=user.account.mobile,
        message=(
            f"Openow admin: new sign-in on {name}, {_clock(attempt.when)}. "
            "Not you? Change your password now."
        ),
        event_key=f"admin-new-device:{attempt.pk}",
    )


def after_failure(attempt: AdminSignInAttempt) -> None:
    from .models import Account

    account = (
        Account.objects.select_related("user")
        .filter(mobile=attempt.mobile, role=Account.Role.ADMIN)
        .first()
    )
    if account is None or not alerts_for(account.user)["failed_tries"]:
        return
    recent = AdminSignInAttempt.objects.filter(
        mobile=attempt.mobile, ok=False, when__gte=timezone.now() - FAILED_WINDOW
    ).count()
    if recent != FAILED_LIMIT:
        return
    _text(
        to=account.mobile,
        message=(
            f"Openow admin: {FAILED_LIMIT} failed sign-in tries on your account. "
            "Not you? Change your password."
        ),
        event_key=f"admin-failed:{attempt.pk}",
    )


def number_changed(old: str, new: str) -> None:
    _text(
        to=old,
        message=(
            f"Openow: your sign-in number was changed to {new[:6]}•••{new[-2:]}. "
            "Not you? Contact Openow now."
        ),
        event_key=f"number-changed:{old}:{new}:{int(timezone.now().timestamp())}",
    )


def authenticator_reset(target_mobile: str) -> None:
    """UI10-7: tell an admin their authenticator was reset by an owner."""
    _text(
        to=target_mobile,
        message=(
            "Openow admin: an owner reset your authenticator. "
            "Sign in with your password to set up a new app."
        ),
        event_key=f"admin-mfa-reset:{target_mobile}:{int(timezone.now().timestamp())}",
    )


def access_changed(target_mobile: str, access: str) -> None:
    """UI31-7: tell an admin their access changed."""
    from .roles import LABELS, SUMMARIES

    words = f"{LABELS.get(access, access)}. {SUMMARIES.get(access, '')}".strip()
    _text(
        to=target_mobile,
        message=f"Openow admin: your role is now {words}",
        event_key=f"admin-access:{target_mobile}:{int(timezone.now().timestamp())}",
    )


def admin_invited(target_mobile: str, url: str, access: str) -> None:
    """UI34-2: the setup link for a new admin."""
    from .roles import LABELS

    _text(
        to=target_mobile,
        message=(
            f"Openow admin: you were added as {LABELS.get(access, access)}. "
            f"Set your password within 24 hours: {url}"
        ),
        event_key=f"admin-invite:{target_mobile}:{int(timezone.now().timestamp())}",
    )


def admin_switched(target_mobile: str, active: bool) -> None:
    """UI34-2: an admin was switched off or back on."""
    words = (
        "switched back on. You can sign in again."
        if active
        else "switched off. You can no longer sign in."
    )
    _text(
        to=target_mobile,
        message=f"Openow admin: your admin access was {words}",
        event_key=f"admin-status:{target_mobile}:{int(timezone.now().timestamp())}",
    )
