"""Admin approves, pauses or disables shops (S3-19.1, shops part).

Rules:
- GET /api/admin/shops lists shops, waiting ones first (filter ?status=),
  with what an admin needs to decide: owner number, area, ID photo present.
- GET /api/admin/shops/{id}/id-photo streams the private ID to admins only,
  and every view is audited.
- POST /api/admin/shops/{id}/approve approves (needs the ID photo, texts the
  merchant). POST /api/admin/shops/{id}/status pauses, disables or restores
  a shop with a reason; a paused or disabled shop drops off the customer
  list at once.
- Everyone but admins gets 403.
"""

from __future__ import annotations

import pytest

from .conftest import make_shop, make_user

JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


@pytest.fixture
def sent_sms(monkeypatch):
    sent: list[dict] = []
    from shops import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


@pytest.fixture
def pending(area, food):
    from django.core.files.base import ContentFile

    shop = make_shop(area, food, status="pending", name="Waiting shop")
    shop.id_photo.save("id.jpg", ContentFile(JPEG), save=True)
    yield shop
    shop.id_photo.delete(save=False)


def test_list_waiting_shops(api, admin, pending) -> None:
    response = api(admin).get("/api/admin/shops?status=pending")

    assert response.status_code == 200
    row = next(r for r in response.json() if r["id"] == pending.pk)
    assert row["owner_mobile"] == pending.owner.account.mobile
    assert row["has_id_photo"] is True
    assert row["area_name"] == pending.area.name


def test_admin_sees_the_id_photo_and_it_is_audited(api, admin, pending) -> None:
    from audit.models import AuditLog

    response = api(admin).get(f"/api/admin/shops/{pending.pk}/id-photo")

    assert response.status_code == 200
    assert b"".join(response.streaming_content).startswith(b"\xff\xd8\xff")
    assert response["Cache-Control"] == "private, no-store"
    assert AuditLog.objects.filter(
        what="shop.id_photo_viewed", target_id=str(pending.pk), who=admin
    ).exists()


def test_missing_id_photo_is_404(api, admin, area, food) -> None:
    shop = make_shop(area, food, status="pending")

    assert api(admin).get(f"/api/admin/shops/{shop.pk}/id-photo").status_code == 404


def test_approve(api, admin, pending, sent_sms) -> None:
    from catalog.models import ShopDocument

    # M6: approval needs the owner ID and a business document approved.
    for kind in ("owner_id", "dti"):
        ShopDocument.objects.create(
            shop=pending, kind=kind, file="x.jpg", status="approved"
        )
    response = api(admin).post(f"/api/admin/shops/{pending.pk}/approve")

    assert response.status_code == 200, response.content
    assert response.json()["status"] == "approved"
    assert len(sent_sms) == 1


def test_approve_without_id_photo_is_refused(api, admin, area, food) -> None:
    shop = make_shop(area, food, status="pending")

    response = api(admin).post(f"/api/admin/shops/{shop.pk}/approve")
    assert response.status_code == 409


def test_pause_hides_the_shop_from_customers(api, admin, area, food) -> None:
    from audit.models import AuditLog

    shop = make_shop(area, food, name="Busy shop")
    response = api(admin).post(
        f"/api/admin/shops/{shop.pk}/status",
        {"status": "paused", "reason": "Unpaid monthly bill"},
        format="json",
    )

    assert response.status_code == 200, response.content
    listed = api().get(f"/api/shops?area={area.pk}").json()["shops"]
    assert shop.pk not in [row["id"] for row in listed]
    entry = AuditLog.objects.get(what="shop.status_changed", target_id=str(shop.pk))
    assert entry.after == {"status": "paused", "reason": "Unpaid monthly bill"}


def test_status_change_needs_a_reason(api, admin, area, food) -> None:
    shop = make_shop(area, food)

    response = api(admin).post(
        f"/api/admin/shops/{shop.pk}/status", {"status": "disabled"}, format="json"
    )
    assert response.status_code == 400


@pytest.mark.parametrize("role", ["customer", "merchant", "rider"])
def test_only_admins(api, set_settings, pending, role) -> None:
    client = api(make_user(role))

    assert client.get("/api/admin/shops").status_code == 403
    assert client.get(f"/api/admin/shops/{pending.pk}/id-photo").status_code == 403
    assert client.post(f"/api/admin/shops/{pending.pk}/approve").status_code == 403


def test_private_files_are_never_cached_or_sniffed(api, admin, pending) -> None:
    """A5: private documents open inline, uncached, with no type sniffing."""
    response = api(admin).get(f"/api/admin/shops/{pending.pk}/id-photo")

    assert response["Cache-Control"] == "private, no-store"
    assert response["X-Content-Type-Options"] == "nosniff"
    assert response["Content-Disposition"].startswith("inline")
