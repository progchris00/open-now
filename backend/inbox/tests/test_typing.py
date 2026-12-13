"""UI20-4: "typing…" hints both ways, and the admins' read time for ticks."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user


@pytest.fixture
def published(monkeypatch):
    import core.events as events

    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(events.transaction, "on_commit", lambda fn, robust=True: fn())

    def keep(channel, kind):
        if kind.startswith("typing"):  # other hints (approvals…) aren't the point
            sent.append((channel, kind))

    monkeypatch.setattr(events, "_send", keep)
    return sent


def test_typing_goes_to_the_other_side_only(
    api, area, food, published, set_settings
) -> None:
    from django.core.cache import cache

    cache.clear()
    admin = make_user("admin")
    shop = make_shop(area, food, name="Kape")
    client = api(admin)
    thread = client.get("/api/admin/inbox/threads/for", {"shop": shop.pk}).json()
    assert (
        client.post(f"/api/admin/inbox/threads/{thread['id']}/typing").status_code
        == 204
    )
    assert published == [(f"user:{shop.owner.pk}", "typing")]
    published.clear()
    # At most one hint a second per person.
    client.post(f"/api/admin/inbox/threads/{thread['id']}/typing")
    assert published == []
    assert api(shop.owner).post("/api/support-chat/typing").status_code == 204
    assert published == [("admins", f"typing|{thread['id']}")]


def test_frame_with_a_payload() -> None:
    from core.events import frame

    assert frame("typing|12") == b'event: typing\ndata: {"thread": 12}\n\n'


def test_the_shop_sees_when_openow_read_it(api, area, food, set_settings) -> None:
    admin = make_user("admin")
    shop = make_shop(area, food, name="Kape")
    owner = api(shop.owner)
    owner.post("/api/support-chat", {"body": "Hello"}, format="json")
    assert owner.get("/api/support-chat").json()["admin_read_at"] is None
    thread = api(admin).get("/api/admin/inbox/threads").json()[0]
    api(admin).get(f"/api/admin/inbox/threads/{thread['id']}/messages")
    assert owner.get("/api/support-chat").json()["admin_read_at"] is not None


def test_reading_tells_the_sender(api, area, food, monkeypatch, set_settings) -> None:
    import core.events as events

    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(events.transaction, "on_commit", lambda fn, robust=True: fn())
    monkeypatch.setattr(
        events, "_send", lambda c, k: sent.append((c, k)) if k == "seen" else None
    )
    admin = make_user("admin")
    shop = make_shop(area, food, name="Kape")
    api(shop.owner).post("/api/support-chat", {"body": "Hello"}, format="json")
    thread = api(admin).get("/api/admin/inbox/threads").json()[0]
    api(admin).get(f"/api/admin/inbox/threads/{thread['id']}/messages")
    api(admin).get(f"/api/admin/inbox/threads/{thread['id']}/messages")
    assert sent == [(f"user:{shop.owner.pk}", "seen")]  # once, not every poll
