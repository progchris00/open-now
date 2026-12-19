"""M6: the shop's profile, its documents and a completeness progress list.

- ShopDocument(shop, kind owner_id | business_permit | dti | barangay_clearance,
  file, status pending | approved | rejected, reason, expires_on). Uploading
  the valid ID also makes a pending owner_id document.
- GET /api/merchant/profile/progress: {percent, done, total, items[{key,
  label, done, required, link}]}.
- PATCH /api/merchant/profile (owner): description, address, pin, storefront;
  a new name on an approved shop waits for an admin (pending_name); the pin
  must stay inside the shop's area.
- Admins review each document (reject needs a reason) and can't approve a
  shop until its owner ID and one business document are approved.
- Documents expiring get reminders (document_reminder_days); past expiry by
  document_grace_days the shop is paused.
"""

from __future__ import annotations

import io
from datetime import timedelta

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from .conftest import make_shop, make_user

PROGRESS = "/api/merchant/profile/progress"
PROFILE = "/api/merchant/profile"
DOCS = "/api/merchant/documents"


def picture(name="doc.jpg") -> SimpleUploadedFile:
    from PIL import Image

    image = Image.effect_noise((400, 300), 60).convert("RGB")
    buffer = io.BytesIO()
    image.save(buffer, "JPEG")
    return SimpleUploadedFile(name, buffer.getvalue(), content_type="image/jpeg")


@pytest.fixture
def admin(set_settings):
    return make_user("admin")


@pytest.fixture
def shop(area, food, set_settings):
    return make_shop(area, food)


@pytest.fixture
def pending(area, food, set_settings):
    return make_shop(area, food, status="pending")


def upload(api, shop, kind="business_permit", **extra):
    return api(shop.owner).post(
        DOCS, {"kind": kind, "file": picture(), **extra}, format="multipart"
    )


def approve_docs(shop, *kinds):
    from catalog.models import ShopDocument

    for kind in kinds:
        ShopDocument.objects.create(
            shop=shop, kind=kind, file="x.jpg", status="approved"
        )


def test_progress_lists_required_items(api, pending) -> None:
    body = api(pending.owner).get(PROGRESS).json()

    keys = {item["key"]: item for item in body["items"]}
    assert keys["name"]["done"] and keys["name"]["required"]
    assert not keys["owner_id"]["done"] and keys["owner_id"]["required"]
    assert not keys["business_document"]["done"]
    assert not keys["cover_photo"]["required"]
    assert body["total"] == len(body["items"])
    assert body["percent"] == round(100 * body["done"] / body["total"])
    assert all(item["link"].startswith("/merchant") for item in body["items"])


def test_owner_uploads_a_document_pending_review(api, pending) -> None:
    reply = upload(api, pending, expires_on="2027-12-31")

    assert reply.status_code == 201, reply.content
    body = reply.json()
    assert body["status"] == "pending" and body["kind"] == "business_permit"
    listed = api(pending.owner).get(DOCS).json()
    assert [row["id"] for row in listed] == [body["id"]]


def test_staff_cannot_see_documents(api, pending, admin, monkeypatch) -> None:
    from shops import staff

    monkeypatch.setattr(staff, "queue_sms", lambda **kwargs: None)
    api(admin).post(
        f"/api/admin/shops/{pending.pk}/staff",
        {"mobile": "09171112222", "name": "Ana", "role": "manager"},
        format="json",
    )
    from accounts.models import Account

    manager = Account.objects.get(mobile="+639171112222").user
    assert api(manager).get(DOCS).status_code == 403


def test_admin_rejects_with_a_reason_then_approves(api, pending, admin) -> None:
    from audit.models import AuditLog

    doc_id = upload(api, pending).json()["id"]
    url = f"/api/admin/documents/{doc_id}/review"

    assert api(admin).post(url, {"approve": False}, format="json").status_code == 400
    rejected = api(admin).post(
        url, {"approve": False, "reason": "Blurry photo"}, format="json"
    )
    assert rejected.json()["status"] == "rejected"
    assert api(pending.owner).get(DOCS).json()[0]["reason"] == "Blurry photo"
    approved = api(admin).post(url, {"approve": True}, format="json")
    assert approved.json()["status"] == "approved"
    assert AuditLog.objects.filter(what="shop.document_reviewed").count() == 2


def test_admin_opens_a_document_privately_and_audited(api, pending, admin) -> None:
    from audit.models import AuditLog

    doc_id = upload(api, pending).json()["id"]
    reply = api(admin).get(f"/api/admin/documents/{doc_id}/file")
    assert reply.status_code == 200
    assert reply["Cache-Control"] == "private, no-store"
    assert AuditLog.objects.filter(what="shop.document_viewed").exists()
    listed = api(admin).get(f"/api/admin/shops/{pending.pk}/documents").json()
    assert listed[0]["id"] == doc_id


def test_approval_needs_the_approved_documents(api, pending, admin) -> None:
    url = f"/api/admin/shops/{pending.pk}/approve"
    refused = api(admin).post(url)
    assert refused.status_code == 409
    assert refused.json()["code"] == "profile_incomplete"
    assert "owner_id" in refused.json()["missing"]

    approve_docs(pending, "owner_id", "dti")
    assert api(admin).post(url).status_code == 200


def test_rename_after_approval_waits_for_an_admin(api, shop, admin) -> None:
    old = shop.name
    reply = api(shop.owner).patch(PROFILE, {"name": "Jollibee"}, format="json")
    assert reply.status_code == 200, reply.content
    shop.refresh_from_db()
    assert shop.name == old and shop.pending_name == "Jollibee"

    decided = api(admin).post(
        f"/api/admin/shops/{shop.pk}/name", {"approve": False}, format="json"
    )
    assert decided.status_code == 200
    shop.refresh_from_db()
    assert shop.name == old and shop.pending_name == ""


def test_pin_must_stay_inside_the_area(api, shop) -> None:
    from audit.models import AuditLog

    far = api(shop.owner).patch(
        PROFILE, {"latitude": 0.0, "longitude": 0.0}, format="json"
    )
    assert far.status_code == 400
    center = shop.area.center
    near = api(shop.owner).patch(
        PROFILE, {"latitude": center.y, "longitude": center.x}, format="json"
    )
    assert near.status_code == 200, near.content
    assert AuditLog.objects.filter(what="shop.pin_moved").exists()


def test_profile_edits_are_for_the_owner(api, shop) -> None:
    other = make_user("customer")
    assert (
        api(other).patch(PROFILE, {"description": "x"}, format="json").status_code
        == 403
    )


def test_expiring_documents_remind_then_pause(shop, set_settings, monkeypatch) -> None:
    from catalog.models import ShopDocument
    from shops import documents

    sent: list[str] = []
    monkeypatch.setattr(documents, "queue_sms", lambda **kw: sent.append(kw["message"]))
    set_settings(document_reminder_days="30,7", document_grace_days=30)
    today = timezone.localdate()
    ShopDocument.objects.create(
        shop=shop,
        kind="business_permit",
        file="x.jpg",
        status="approved",
        expires_on=today + timedelta(days=7),
    )

    documents.check_expiry(today=today)
    documents.check_expiry(today=today)  # once per reminder day
    assert len(sent) == 1

    documents.check_expiry(today=today + timedelta(days=38))
    shop.refresh_from_db()
    assert shop.status == "paused"


def test_new_settings_are_described() -> None:
    from settings_store.descriptions import DESCRIPTIONS

    for key in ("shop_min_products", "document_reminder_days", "document_grace_days"):
        assert key in DESCRIPTIONS
