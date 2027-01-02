"""UI39-3: the support chat says when you last read it (before this load
marks it read), so the app can draw a "New messages" line."""

from __future__ import annotations

from .conftest import make_user
from .test_inbox import admin, thread_for  # noqa: F401


def test_last_read_at_is_the_time_before_this_load(api, admin, area) -> None:  # noqa: F811
    from riders.models import Rider

    rider = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", name="Juan"
    )
    thread = thread_for(api(admin), rider=rider.pk)
    api(admin).post(
        f"/api/admin/inbox/threads/{thread['id']}/messages",
        {"body": "Hi"},
        format="json",
    )
    client = api(rider.user)
    first = client.get("/api/support-chat").json()
    assert first["last_read_at"] is None
    second = client.get("/api/support-chat").json()
    assert second["last_read_at"] is not None
