"""UI18-4: instant updates.

A change publishes a short hint ("support", "inbox", "notification") to a
Redis channel after the transaction commits; the events service streams it
to the signed-in browsers as Server-Sent Events (core/event_views.py), and
the apps refetch what changed. No message text is sent, only the kind.

Publishing never breaks a request: if Redis is down the hint is dropped and
the apps' polling (slower when the stream is up) catches up.
"""

from __future__ import annotations

import logging

from django.conf import settings
from django.db import transaction

log = logging.getLogger(__name__)

PREFIX = "openow:events:"
ADMINS = "admins"


def frame(kind: str) -> bytes:
    """One SSE message. "typing|12" carries a thread id (UI20-4)."""
    name, _, thread = kind.partition("|")
    data = f'{{"thread": {int(thread)}}}' if thread.isdigit() else "{}"
    return f"event: {name}\ndata: {data}\n\n".encode()


def channels_for(user) -> list[str]:
    """A person's own channel, plus the admins' channel for admins."""
    from accounts.permissions import role_of

    channels = [f"user:{user.pk}"]
    if role_of(user) == "admin":
        channels.append(ADMINS)
    return channels


_redis = None


def _client():
    global _redis
    if _redis is None:
        import redis

        _redis = redis.Redis.from_url(settings.EVENTS_REDIS_URL, socket_timeout=1)
    return _redis


def _send(channel: str, kind: str) -> None:
    try:
        _client().publish(PREFIX + channel, kind)
    except Exception:  # noqa: BLE001 — a lost hint is fine; polling catches up
        log.warning("event %s to %s not published", kind, channel, exc_info=True)


def publish(channel: str, kind: str) -> None:
    """Send `kind` to `channel` once the current transaction commits."""

    def hint() -> None:
        _send(channel, kind)

    # Marked, so tests counting their own after-commit work can skip hints.
    hint.live_hint = True  # type: ignore[attr-defined]
    transaction.on_commit(hint, robust=True)


def without_hints(callbacks) -> list:
    """The after-commit callbacks that aren't live hints (for tests)."""
    return [c for c in callbacks if not getattr(c, "live_hint", False)]


def to_user(user, kind: str) -> None:
    if user is not None:
        publish(f"user:{user.pk}", kind)


def to_admins(kind: str) -> None:
    publish(ADMINS, kind)
