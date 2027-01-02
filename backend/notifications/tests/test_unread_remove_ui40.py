"""UI40-1: mark a notification unread again, or remove it. Own rows only;
someone else's id is 404 (it doesn't say the row exists)."""

from __future__ import annotations

from catalog.tests.factories import make_user

from .test_notifications_ui39 import _make


def test_mark_unread(api, set_settings) -> None:
    me = make_user("customer")
    row = _make(me, "order", read=True)
    client = api(me)
    reply = client.post(f"/api/notifications/{row.pk}/unread")
    assert reply.status_code == 200 and reply.json() == {"unread": 1}
    row.refresh_from_db()
    assert row.read_at is None
    # Again is fine.
    assert client.post(f"/api/notifications/{row.pk}/unread").status_code == 200


def test_remove(api, set_settings) -> None:
    me = make_user("customer")
    row = _make(me, "order")
    client = api(me)
    assert client.delete(f"/api/notifications/{row.pk}").status_code == 204
    assert client.get("/api/notifications").json()["results"] == []
    assert client.delete(f"/api/notifications/{row.pk}").status_code == 404


def test_someone_elses_is_404(api, set_settings) -> None:
    me = make_user("customer")
    theirs = _make(make_user("customer"), "order", read=True)
    client = api(me)
    assert client.post(f"/api/notifications/{theirs.pk}/unread").status_code == 404
    assert client.delete(f"/api/notifications/{theirs.pk}").status_code == 404
