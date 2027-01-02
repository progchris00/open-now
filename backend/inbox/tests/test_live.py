"""UI18-4: instant updates. Changes are published to Redis (after commit) and
streamed to signed-in browsers at /api/events as Server-Sent Events. Only a
hint is sent ("support", "inbox", "notification"), never message text."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user


@pytest.fixture
def published(monkeypatch):
    import core.events as events

    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(events.transaction, "on_commit", lambda fn, robust=True: fn())
    monkeypatch.setattr(
        events, "_send", lambda channel, kind: sent.append((channel, kind))
    )
    return sent


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def test_frames_and_channels(admin) -> None:
    from core.events import channels_for, frame

    assert frame("inbox") == b"event: inbox\ndata: {}\n\n"
    shopper = make_user("customer")
    assert channels_for(admin) == [f"user:{admin.pk}", "admins"]
    assert channels_for(shopper) == [f"user:{shopper.pk}"]


def test_support_messages_publish_both_ways(api, admin, area, food, published) -> None:
    shop = make_shop(area, food, name="Kape")
    client = api(admin)
    thread = client.get("/api/admin/inbox/threads/for", {"shop": shop.pk}).json()
    client.post(
        f"/api/admin/inbox/threads/{thread['id']}/messages",
        {"body": "Hi"},
        format="json",
    )
    assert (f"user:{shop.owner.pk}", "support") in published
    assert (f"user:{shop.owner.pk}", "notification") in published
    published.clear()
    api(shop.owner).post("/api/support-chat", {"body": "Hello"}, format="json")
    assert ("admins", "inbox") in published


def test_a_redis_outage_never_breaks_the_request(
    api, admin, area, food, monkeypatch
) -> None:
    import core.events as events

    monkeypatch.setattr(events.transaction, "on_commit", lambda fn, robust=True: fn())

    def down(*_args, **_kwargs):
        raise ConnectionError("redis is down")

    monkeypatch.setattr(events, "_client", down)
    shop = make_shop(area, food, name="Kape")
    sent = api(shop.owner).post("/api/support-chat", {"body": "Hello"}, format="json")
    assert sent.status_code == 201


def test_the_stream_needs_a_sign_in(set_settings) -> None:
    from django.test import Client

    response = Client().get("/api/events")
    assert response.status_code == 401
