"""UI18-3: photos in Openow support messages (permits, receipts, QRs)."""

from __future__ import annotations

import io

import pytest

from .conftest import make_shop, make_user


@pytest.fixture
def admin(set_settings):
    set_settings(pickup_photo_max_mb=5)
    return make_user("admin")


def photo(kind="JPEG", name="permit.jpg"):
    from django.core.files.uploadedfile import SimpleUploadedFile
    from PIL import Image

    data = io.BytesIO()
    Image.new("RGB", (900, 600), (20, 120, 60)).save(data, kind)
    return SimpleUploadedFile(name, data.getvalue())


def test_shop_sends_a_photo_and_only_the_two_sides_open_it(api, admin, area, food):
    shop = make_shop(area, food, name="Kape")
    owner = api(shop.owner)
    sent = owner.post(
        "/api/support-chat", {"body": "", "photo": photo()}, format="multipart"
    )
    assert sent.status_code == 201, sent.json()
    url = sent.json()["photo_url"]
    assert url and url.startswith("/api/support-photos/")
    assert owner.get(url).status_code == 200
    reply = api(admin).get(url)
    assert reply.status_code == 200 and reply["Cache-Control"] == "private, no-store"
    stranger = make_shop(area, food, name="Other")
    assert api(stranger.owner).get(url).status_code == 404
    row = api(admin).get("/api/admin/inbox/threads").json()[0]
    assert row["last_message"] == "📷 Photo"


def test_admin_sends_photo_with_text(api, admin, area, food):
    shop = make_shop(area, food, name="Kape")
    client = api(admin)
    thread = client.get("/api/admin/inbox/threads/for", {"shop": shop.pk}).json()
    sent = client.post(
        f"/api/admin/inbox/threads/{thread['id']}/messages",
        {"body": "Like this one", "photo": photo("PNG", "sample.png")},
        format="multipart",
    )
    assert sent.status_code == 201
    assert sent.json()["body"] == "Like this one" and sent.json()["photo_url"]


def test_bad_or_empty_messages_are_refused(api, admin, area, food):
    from django.core.files.uploadedfile import SimpleUploadedFile

    shop = make_shop(area, food, name="Kape")
    owner = api(shop.owner)
    empty = owner.post("/api/support-chat", {"body": " "}, format="json")
    assert empty.status_code == 400
    fake = SimpleUploadedFile("x.jpg", b"not an image")
    bad = owner.post("/api/support-chat", {"photo": fake}, format="multipart")
    assert bad.status_code == 400 and bad.json()["code"] == "invalid_photo"
    text = owner.post("/api/support-chat", {"body": "Text still works"}, format="json")
    assert text.status_code == 201 and text.json()["photo_url"] is None
