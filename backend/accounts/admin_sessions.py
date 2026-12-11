"""UI8-7: admin sessions (list, end one, end the others), the sign-in history
with failures, and changing the password.

Each verified admin sign-in records an AdminSession (browser, IP) and an
AdminSignInAttempt; failed password or code steps record an attempt too.
Ending a session deletes it from the session store, so that browser is
signed out at its next request. IPs are shown with the last part hidden.
"""

from __future__ import annotations

import re

from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.contrib.sessions.backends.db import SessionStore
from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone

from audit.log import record

from .admin_auth import AdminSignInError
from .models import Account, AdminAuthenticator, AdminSession, AdminSignInAttempt
from .totp import matching_step

TOUCH_SECONDS = 300


def _client(request) -> tuple[str, str | None]:
    agent = (request.META.get("HTTP_USER_AGENT") or "")[:300]
    forwarded = (request.META.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
    ip = forwarded or request.META.get("REMOTE_ADDR") or None
    return agent, ip


def device(agent: str) -> str:
    """'Chrome on Windows', 'Safari on iPhone', or 'Unknown device'."""
    browser = next(
        (
            name
            for pattern, name in [
                (r"Edg/", "Edge"),
                (r"OPR/|Opera", "Opera"),
                (r"Firefox/", "Firefox"),
                (r"Chrome/", "Chrome"),
                (r"Safari/", "Safari"),
            ]
            if re.search(pattern, agent)
        ),
        None,
    )
    system = next(
        (
            name
            for pattern, name in [
                (r"iPhone", "iPhone"),
                (r"iPad", "iPad"),
                (r"Android", "Android"),
                (r"Windows", "Windows"),
                (r"Mac OS X|Macintosh", "Mac"),
                (r"Linux", "Linux"),
            ]
            if re.search(pattern, agent)
        ),
        None,
    )
    if browser and system:
        return f"{browser} on {system}"
    return browser or system or "Unknown device"


def masked(ip: str | None) -> str:
    if not ip:
        return "Unknown"
    if ":" in ip:
        return ":".join(ip.split(":")[:3]) + ":…"
    return ".".join(ip.split(".")[:3]) + ".x"


def attempt(
    request, mobile: str, *, ok: bool, reason: str = "", user=None
) -> AdminSignInAttempt:
    from .admin_alerts import after_failure, after_sign_in

    agent, ip = _client(request)
    row = AdminSignInAttempt.objects.create(
        mobile=mobile, user=user, ok=ok, reason=reason, user_agent=agent, ip=ip
    )
    # UI8-8: security texts (new device, repeated failures).
    if ok and user is not None:
        after_sign_in(user, row)
    elif not ok:
        after_failure(row)
    return row


def started(request, user) -> None:
    """After login(): remember this browser's session."""
    if not request.session.session_key:
        request.session.save()
    agent, ip = _client(request)
    AdminSession.objects.update_or_create(
        session_key=request.session.session_key,
        defaults={
            "user": user,
            "user_agent": agent,
            "ip": ip,
            "last_seen_at": timezone.now(),
        },
    )
    attempt(request, user.account.mobile, ok=True, user=user)


def touch(request) -> None:
    key = getattr(request.session, "session_key", None)
    if not key or cache.get(f"admin-session-seen:{key}"):
        return
    cache.set(f"admin-session-seen:{key}", True, TOUCH_SECONDS)
    AdminSession.objects.filter(session_key=key).update(last_seen_at=timezone.now())


def _live(user):
    from django.contrib.sessions.models import Session

    rows = AdminSession.objects.filter(user=user)
    live = set(
        Session.objects.filter(
            session_key__in=rows.values("session_key"), expire_date__gt=timezone.now()
        ).values_list("session_key", flat=True)
    )
    rows.exclude(session_key__in=live).delete()
    return AdminSession.objects.filter(user=user)


def sessions_of(request) -> list[dict]:
    current = request.session.session_key
    return [
        {
            "id": s.pk,
            "device": device(s.user_agent),
            "ip": masked(s.ip),
            "started": s.created_at,
            "last_seen": s.last_seen_at,
            "current": s.session_key == current,
        }
        for s in _live(request.user)
    ]


def _end(row: AdminSession) -> None:
    SessionStore(session_key=row.session_key).delete()
    row.delete()


def end_session(request, pk: int) -> bool:
    row = AdminSession.objects.filter(user=request.user, pk=pk).first()
    if row is None:
        return False
    if row.session_key == request.session.session_key:
        raise AdminSignInError("this_device", "Use Log out to end this session.")
    _end(row)
    record(who=request.user, what="admin.session_ended", target=request.user.account)
    return True


def end_others(request) -> int:
    rows = list(
        AdminSession.objects.filter(user=request.user).exclude(
            session_key=request.session.session_key
        )
    )
    for row in rows:
        _end(row)
    if rows:
        record(
            who=request.user,
            what="admin.sessions_ended",
            target=request.user.account,
            after={"ended": len(rows)},
        )
    return len(rows)


def history(user, *, failed_only: bool = False, limit: int = 50) -> list[dict]:
    mobile = Account.objects.filter(user=user).values_list("mobile", flat=True).first()
    rows = AdminSignInAttempt.objects.filter(mobile=mobile)
    if failed_only:
        rows = rows.filter(ok=False)
    return [
        {
            "when": r.when,
            "ok": r.ok,
            "reason": r.reason,
            "device": device(r.user_agent),
            "ip": masked(r.ip),
        }
        for r in rows[:limit]
    ]


def change_password(request, current: str, new: str, code: str) -> None:
    user = request.user
    if not user.check_password(current):
        raise AdminSignInError("wrong_password", "Your current password is not right.")
    authenticator = AdminAuthenticator.objects.filter(user=user).first()
    step = (
        matching_step(authenticator.secret, code, after=authenticator.last_step)
        if authenticator
        else None
    )
    if step is None:
        raise AdminSignInError("bad_code", "That authenticator code is not right.")
    try:
        validate_password(new, user)
    except DjangoValidationError as error:
        raise AdminSignInError("weak_password", " ".join(error.messages)) from error
    if len(new) < 12:
        raise AdminSignInError("weak_password", "Use at least 12 characters.")
    authenticator.last_step = step
    authenticator.save(update_fields=["last_step"])
    user.set_password(new)
    user.save(update_fields=["password"])
    old_key = request.session.session_key
    update_session_auth_hash(request, user)  # keeps this browser signed in (new key)
    AdminSession.objects.filter(user=user, session_key=old_key).update(
        session_key=request.session.session_key
    )
    end_others(request)
    record(who=user, what="admin.password_changed", target=user.account)


class TouchAdminSessionMiddleware:
    """Notes when an admin browser was last active (at most every 5 minutes)."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        user = getattr(request, "user", None)
        if (
            request.path.startswith("/api/admin/")
            and user is not None
            and user.is_authenticated
        ):
            touch(request)
        return response
