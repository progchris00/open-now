"""UI15-5: an admin pokes a shop that hasn't checked in."""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


def url(shop) -> str:
    return f"/api/admin/shops/{shop.pk}/poke"


def test_poke_notifies_audits_and_shows_on_the_merchant_side(
    api, admin, area, food
) -> None:
    from audit.models import AuditLog
    from notifications.models import Notification

    shop = make_shop(area, food, name="Kape")
    response = api(admin).post(url(shop))
    assert response.status_code == 201, response.json()
    assert response.json()["poked_at"]
    note = Notification.objects.filter(user=shop.owner, kind="checkin_poke").first()
    assert note and "open today" in note.title.lower()
    assert AuditLog.objects.filter(what="shop.poked", target_id=str(shop.pk)).exists()
    # The merchant app sees it and pops up the check-in.
    checkin = api(shop.owner).get("/api/merchant/checkin").json()
    assert checkin["poked_at"] is not None
    # Today's shops shows when it was poked.
    row = next(
        r
        for r in api(admin).get("/api/admin/shops-today", {"area": area.pk}).json()
        if r["id"] == shop.pk
    )
    assert row["last_poke_at"] is not None and row["pokes_today"] == 1


def test_once_per_cooldown(api, admin, area, food) -> None:
    shop = make_shop(area, food)
    client = api(admin)
    assert client.post(url(shop)).status_code == 201
    again = client.post(url(shop))
    assert again.status_code == 429
    assert again.json()["code"] == "poke_too_soon"


def test_no_poke_after_an_answer_and_answering_clears_it(
    api, admin, area, food
) -> None:
    shop = make_shop(area, food)
    client = api(admin)
    assert client.post(url(shop)).status_code == 201
    api(shop.owner).post("/api/merchant/checkin", {"answer": "usual"}, format="json")
    assert api(shop.owner).get("/api/merchant/checkin").json()["poked_at"] is None
    from catalog.models import ShopPoke

    ShopPoke.objects.filter(shop=shop).update(
        created_at=ShopPoke.objects.get(shop=shop).created_at.replace(year=2000)
    )
    late = client.post(url(shop))
    assert late.status_code == 409 and late.json()["code"] == "already_checked_in"


def test_poke_all_skips_answered_and_recent(api, admin, area, food) -> None:
    a, b, c = make_shop(area, food), make_shop(area, food), make_shop(area, food)
    client = api(admin)
    client.post(url(a))
    api(b.owner).post("/api/merchant/checkin", {"answer": "usual"}, format="json")
    response = client.post(
        "/api/admin/shops/poke", {"ids": [a.pk, b.pk, c.pk]}, format="json"
    )
    assert response.status_code == 200
    assert response.json() == {"poked": [c.pk], "skipped": 2}


def test_sms_only_when_the_setting_is_on(
    api, admin, area, food, set_settings, monkeypatch
) -> None:
    from ops import pokes

    sent = []
    monkeypatch.setattr(pokes, "queue_sms", lambda **kw: sent.append(kw))
    shop = make_shop(area, food)
    api(admin).post(url(shop))
    assert sent == []
    set_settings(poke_sms_enabled=True)
    other = make_shop(area, food)
    api(admin).post(url(other))
    assert [m["template"] for m in sent] == ["checkin_poke"]


def test_admins_only(api, set_settings, area, food) -> None:
    shop = make_shop(area, food)
    assert api(make_user("customer")).post(url(shop)).status_code == 403
