"""UI36-8: a weekly summary of admin changes, for owners.

Every Monday at 08:00 Manila, owners (and Full admins who turn it on in
Security → Sign-in alerts) get the last 7 days: admins added, role changes,
switched off and on, owner resets, failed sign-ins (and the numbers tried
most) and step-ups. A notification links to the Audit log from that day; a
short text goes too when anything happened. A quiet week is a notification
only. Other roles never get it.
"""

from __future__ import annotations

from collections import Counter
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

DAYS = 7

# What each number counts, by audit code.
CODES = {
    "added": ["admin.invited"],
    "role_changes": ["admin.access_changed"],
    "switched_off": ["admin.switched_off", "admin.auto_switched_off"],
    "switched_on": ["admin.switched_on"],
    "owner_resets": ["admin.mfa_reset_by_owner"],
    "step_ups": ["admin.step_up"],
}


def summary(now=None) -> dict:
    from audit.models import AuditLog

    from .models import AdminSignInAttempt

    now = now or timezone.now()
    start = now - timedelta(days=DAYS)
    entries = Counter(
        AuditLog.objects.filter(
            when__gte=start, when__lt=now, what__startswith="admin."
        ).values_list("what", flat=True)
    )
    got = {key: sum(entries[c] for c in codes) for key, codes in CODES.items()}
    failed = Counter(
        AdminSignInAttempt.objects.filter(
            ok=False, when__gte=start, when__lt=now
        ).values_list("mobile", flat=True)
    )
    got["failed_sign_ins"] = sum(failed.values())
    got["top_failed"] = [mobile for mobile, _ in failed.most_common(3)]
    got["since"] = timezone.localdate(start)
    return got


def _plural(n: int, one: str, many: str) -> str:
    return f"{n} {one if n == 1 else many}"


def words(got: dict) -> list[str]:
    parts = [
        ("added", "admin added", "admins added"),
        ("role_changes", "role change", "role changes"),
        ("switched_off", "switched off", "switched off"),
        ("switched_on", "switched back on", "switched back on"),
        ("owner_resets", "authenticator reset", "authenticator resets"),
        ("failed_sign_ins", "failed sign-in", "failed sign-ins"),
    ]
    return [_plural(got[key], one, many) for key, one, many in parts if got[key]]


def recipients():
    from .admin_alerts import alerts_for
    from .models import Account

    admins = Account.objects.select_related("user").filter(
        role=Account.Role.ADMIN,
        status=Account.Status.ACTIVE,
        user__is_active=True,
    )
    for account in admins:
        if not (account.is_owner or account.admin_access == "full"):
            continue
        if alerts_for(account.user)["weekly_summary"]:
            yield account


def send_weekly(now=None) -> int:
    """Send this week's summary once to each recipient. Returns how many."""
    from notifications.models import Notification
    from notifications.services import notify

    from .admin_alerts import _text

    now = now or timezone.now()
    got = summary(now)
    said = words(got)
    week = timezone.localdate(now).isocalendar()
    key = f"{week.year}-W{week.week:02d}"
    link = f"/admin/audit?start={got['since'].isoformat()}"
    sent = 0
    for account in recipients():
        event_key = f"admin-weekly:{key}:{account.pk}"
        # Once a week: a repeat run sends nothing.
        if Notification.objects.filter(user=account.user, event_key=event_key).exists():
            continue
        if said:
            title = "Admin weekly: " + ", ".join(said[:2])
            body = "Last 7 days: " + ", ".join(said) + "."
            if got["top_failed"]:
                body += " Most failed tries: " + ", ".join(got["top_failed"]) + "."
        else:
            title = "Admin weekly: all quiet"
            body = "No admin changes and no failed sign-ins in the last 7 days."
        notify(
            account.user,
            kind="admin_weekly",
            title=title,
            body=body,
            link=link,
            event_key=event_key,
        )
        if said:
            _text(
                to=account.mobile,
                message=(
                    "Openow admin weekly: "
                    + ", ".join(said)
                    + f". Details: {settings.SITE_URL}{link}"
                ),
                event_key=event_key,
            )
        sent += 1
    return sent
