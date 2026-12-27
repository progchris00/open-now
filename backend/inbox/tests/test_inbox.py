"""UI16-5: messages between Openow admins and a shop or a rider."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def thread_for(client, **party):
    response = client.get("/api/admin/inbox/threads/for", party)
    assert response.status_code == 200, response.json()
    return response.json()


def test_admin_writes_a_shop_and_the_shop_replies(api, admin, area, food) -> None:
    from notifications.models import Notification

    shop = make_shop(area, food, name="Kape")
    client = api(admin)
    thread = thread_for(client, shop=shop.pk)
    assert thread["party_name"] == "Kape" and thread["party_kind"] == "shop"
    sent = client.post(
        f"/api/admin/inbox/threads/{thread['id']}/messages",
        {"body": "Hi, please upload your permit."},
        format="json",
    )
    assert sent.status_code == 201
    assert Notification.objects.filter(user=shop.owner, kind="support_message").exists()
    owner = api(shop.owner)
    assert owner.get("/api/support-chat/unread").json() == {"unread": 1}
    mine = owner.get("/api/support-chat").json()
    assert [m["body"] for m in mine["messages"]] == ["Hi, please upload your permit."]
    assert mine["messages"][0]["side"] == "admin" and mine["messages"][0][
        "author"
    ].endswith("Openow")
    assert owner.get("/api/support-chat/unread").json() == {
        "unread": 0
    }  # reading marks it read
    assert (
        owner.post(
            "/api/support-chat", {"body": "Uploaded!"}, format="json"
        ).status_code
        == 201
    )
    listing = client.get("/api/admin/inbox/threads").json()
    row = next(t for t in listing if t["id"] == thread["id"])
    assert row["unread"] == 1 and row["last_message"] == "Uploaded!"
    assert client.get("/api/admin/inbox/unread").json()["unread"] >= 1
    messages = client.get(f"/api/admin/inbox/threads/{thread['id']}/messages").json()
    assert [m["side"] for m in messages] == ["admin", "party"]


def test_riders_have_their_own_thread(api, admin, area) -> None:
    from riders.models import Rider

    rider = Rider.objects.create(
        user=make_user("rider"), area=area, status="approved", name="Juan"
    )
    thread = thread_for(api(admin), rider=rider.pk)
    assert thread["party_kind"] == "rider" and thread["party_name"] == "Juan"
    api(admin).post(
        f"/api/admin/inbox/threads/{thread['id']}/messages",
        {"body": "Hello Juan"},
        format="json",
    )
    assert (
        api(rider.user).get("/api/support-chat").json()["messages"][0]["body"]
        == "Hello Juan"
    )


def test_others_cannot_read_a_thread(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    thread = thread_for(api(admin), shop=shop.pk)
    stranger = api(make_user("customer"))
    assert (
        stranger.get(f"/api/admin/inbox/threads/{thread['id']}/messages").status_code
        == 403
    )
    assert stranger.get("/api/support-chat").status_code == 403


def test_limits_and_read_only(api, admin, area, food, monkeypatch) -> None:
    from catalog.models import Shop
    from inbox import services

    monkeypatch.setattr(services, "PER_MINUTE", 2)
    shop = make_shop(area, food)
    client = api(admin)
    thread = thread_for(client, shop=shop.pk)
    url = f"/api/admin/inbox/threads/{thread['id']}/messages"
    assert client.post(url, {"body": ""}, format="json").status_code == 400
    assert client.post(url, {"body": "x" * 1001}, format="json").status_code == 400
    assert client.post(url, {"body": "one"}, format="json").status_code == 201
    assert client.post(url, {"body": "two"}, format="json").status_code == 201
    assert client.post(url, {"body": "three"}, format="json").status_code == 429
    # UI57: a disabled shop can still reach Openow support (the only way in).
    Shop.objects.filter(pk=shop.pk).update(status="disabled")
    monkeypatch.setattr(services, "PER_MINUTE", 20)
    assert (
        api(shop.owner)
        .post("/api/support-chat", {"body": "hi"}, format="json")
        .status_code
        == 201
    )


def test_thread_list_has_messenger_details(api, admin, area, food) -> None:
    """UI19-1: who wrote last ("You: "), when they read it ("Seen"), the photo."""
    shop = make_shop(area, food, name="Kape")
    client = api(admin)
    thread = thread_for(client, shop=shop.pk)
    assert thread["photo"] is None and thread["party_read_at"] is None
    client.post(
        f"/api/admin/inbox/threads/{thread['id']}/messages",
        {"body": "Hi"},
        format="json",
    )
    row = next(
        t
        for t in client.get("/api/admin/inbox/threads").json()
        if t["id"] == thread["id"]
    )
    assert row["last_side"] == "admin" and row["party_read_at"] is None
    api(shop.owner).get("/api/support-chat")
    row = next(
        t
        for t in client.get("/api/admin/inbox/threads").json()
        if t["id"] == thread["id"]
    )
    assert row["party_read_at"] is not None
