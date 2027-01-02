"""UI36-2: admin sessions end after a while without activity.

After admin_idle_minutes (default 30) with no real use, or 12 hours after
signing in, the next request signs the admin out (401 idle_signed_out).
Requests the page makes by itself while nobody touches it carry
X-Background: 1 and don't count as activity. Only sessions that passed
the authenticator step are watched; customers, shops and riders aren't.
"""

from __future__ import annotations

import time

from django.contrib.auth import logout
from django.http import JsonResponse

LAST_ACTIVE = "admin_last_active"
SIGNED_IN_AT = "admin_signed_in_at"
MOST_SECONDS = 12 * 3600


def idle_minutes() -> int:
    from settings_store.cache import get_setting

    try:
        return int(get_setting("admin_idle_minutes"))
    except Exception:  # noqa: BLE001 - a missing setting must not lock anyone out
        return 30


class AdminIdleMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        from .admin_auth import VERIFIED

        session = getattr(request, "session", None)
        user = getattr(request, "user", None)
        if (
            session is None
            or user is None
            or not user.is_authenticated
            or session.get(VERIFIED) != user.pk
        ):
            return self.get_response(request)
        now = time.time()
        last = float(session.get(LAST_ACTIVE) or now)
        started = float(session.setdefault(SIGNED_IN_AT, now))
        if now - last > idle_minutes() * 60 or now - started > MOST_SECONDS:
            from audit.log import record

            from .models import Account

            account = Account.objects.filter(user=user).first()
            if account is not None:
                record(who=user, what="admin.idle_signed_out", target=account)
            logout(request)
            return JsonResponse(
                {
                    "code": "idle_signed_out",
                    "detail": "You were signed out after a while without activity.",
                    "minutes": idle_minutes(),
                },
                status=401,
            )
        if request.headers.get("X-Background") != "1" or LAST_ACTIVE not in session:
            session[LAST_ACTIVE] = now
        return self.get_response(request)
