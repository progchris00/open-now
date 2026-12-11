"""Rider signs up, is approved and goes online (S3-07.1, S3-08.1, S3-19.1).

Rules:
- A signed-in customer signs up as a rider for one pilot area; the account
  becomes a rider waiting for approval.
- The driver's license and a selfie are private photos (like the shop ID).
  The orientation video is a setting (rider_orientation_url); watching it
  is recorded. Approval needs both photos and the orientation.
- An approved rider goes online with the cash on hand (offers only show
  orders they can pay for) and goes offline. Cash on hand can't be negative.
- Admins list riders, view the photos (audited), approve with an SMS, and
  pause or disable with a reason.
"""

from __future__ import annotations

from io import BytesIO

import pytest

from .conftest import make_user

SIGNUP_URL = "/api/rider/signup"


def _real(kind: str, size=(2400, 1800)) -> bytes:
    """A real, noisy photo (G1: IDs are opened and compressed by Pillow)."""
    from PIL import Image

    out = BytesIO()
    smooth = Image.linear_gradient("L").resize(size)
    grain = Image.effect_noise(size, 12)
    picture = Image.blend(smooth, grain, 0.3).convert("RGB")
    picture.save(out, kind, quality=90)
    return out.getvalue()


JPEG = _real("JPEG")
PNG = _real("PNG", (400, 300))

ME_URL = "/api/rider/me"


def upload(name="photo.jpg"):
    file = BytesIO(JPEG)
    file.name = name
    return file


@pytest.fixture
def customer(set_settings):
    return make_user("customer")


@pytest.fixture
def sent_sms(monkeypatch):
    sent: list[dict] = []
    from riders import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


def sign_up(api, user, area):
    return api(user).post(
        SIGNUP_URL, {"area": area.pk, "name": "Pedro Penduko"}, format="json"
    )


@pytest.fixture
def rider(api, customer, area):
    assert sign_up(api, customer, area).status_code == 201
    customer.refresh_from_db()
    return customer


@pytest.fixture
def ready_rider(api, rider):
    """A rider with both photos and the orientation done, still waiting."""
    from riders.models import Rider

    for kind in ("license", "selfie"):
        response = api(rider).post(
            f"/api/rider/photos/{kind}", {"photo": upload()}, format="multipart"
        )
        assert response.status_code == 200, response.content
    assert api(rider).post("/api/rider/orientation").status_code == 200
    yield rider
    profile = Rider.objects.get(user=rider)
    profile.license_photo.delete(save=False)
    profile.selfie.delete(save=False)


def approve(api, rider_user):
    from riders.models import Rider

    admin = make_user("admin")
    profile = Rider.objects.get(user=rider_user)
    return api(admin).post(f"/api/admin/riders/{profile.pk}/approve")


def test_signup_makes_a_waiting_rider(api, customer, area) -> None:
    response = sign_up(api, customer, area)

    assert response.status_code == 201, response.content
    body = response.json()
    assert body["status"] == "pending"
    assert body["has_license"] is False and body["has_selfie"] is False
    assert body["orientation_done"] is False
    customer.account.refresh_from_db()
    assert customer.account.role == "rider"


def test_signup_once(api, rider, area) -> None:
    assert sign_up(api, rider, area).status_code == 409


@pytest.mark.parametrize("role", ["merchant", "admin"])
def test_other_roles_cannot_sign_up(api, set_settings, area, role) -> None:
    assert sign_up(api, make_user(role), area).status_code == 403


def test_photos_are_private_and_checked(api, rider) -> None:
    from django.conf import settings

    from riders.models import Rider

    bad = BytesIO(b"%PDF not a photo")
    bad.name = "x.pdf"
    refused = api(rider).post(
        "/api/rider/photos/license", {"photo": bad}, format="multipart"
    )
    assert refused.status_code == 400

    ok = api(rider).post(
        "/api/rider/photos/license", {"photo": upload()}, format="multipart"
    )
    assert ok.json()["has_license"] is True
    profile = Rider.objects.get(user=rider)
    assert profile.license_photo.storage.location == str(settings.PRIVATE_MEDIA_ROOT)
    assert "rider-ids" not in ok.content.decode()
    profile.license_photo.delete(save=False)


def test_orientation_url_comes_from_settings(api, rider, set_settings) -> None:
    set_settings(rider_orientation_url="https://example.org/orientation")

    assert api(rider).get(ME_URL).json()["orientation_url"] == (
        "https://example.org/orientation"
    )


def test_approval_needs_photos_and_orientation(api, rider) -> None:
    assert approve(api, rider).status_code == 409


def test_admin_approves_and_texts_the_rider(api, ready_rider, sent_sms) -> None:
    response = approve(api, ready_rider)

    assert response.status_code == 200, response.content
    assert response.json()["status"] == "approved"
    assert sent_sms and "approved" in sent_sms[0]["message"]


def test_admin_sees_the_photos_audited(api, ready_rider) -> None:
    from audit.models import AuditLog
    from riders.models import Rider

    admin = make_user("admin")
    profile = Rider.objects.get(user=ready_rider)
    listed = api(admin).get("/api/admin/riders?status=pending").json()
    assert profile.pk in [row["id"] for row in listed]

    response = api(admin).get(f"/api/admin/riders/{profile.pk}/photos/selfie")
    assert response.status_code == 200
    assert response["Cache-Control"] == "private, no-store"
    assert AuditLog.objects.filter(what="rider.photo_viewed", who=admin).exists()


def test_admin_pauses_a_rider(api, ready_rider, sent_sms) -> None:
    from riders.models import Rider

    approve(api, ready_rider)
    admin = make_user("admin")
    profile = Rider.objects.get(user=ready_rider)
    response = api(admin).post(
        f"/api/admin/riders/{profile.pk}/status",
        {"status": "paused", "reason": "Complaint under review"},
        format="json",
    )

    assert response.status_code == 200
    profile.refresh_from_db()
    assert profile.status == "paused" and profile.online is False


def test_waiting_rider_cannot_go_online(api, rider) -> None:
    response = api(rider).post(
        "/api/rider/online", {"cash_on_hand": "1000.00"}, format="json"
    )

    assert response.status_code == 409


def test_approved_rider_goes_online_with_cash(api, ready_rider, sent_sms) -> None:
    from audit.models import AuditLog

    approve(api, ready_rider)
    response = api(ready_rider).post(
        "/api/rider/online", {"cash_on_hand": "1000.00"}, format="json"
    )

    assert response.status_code == 200, response.content
    body = response.json()
    assert body["online"] is True and body["cash_on_hand"] == "1000.00"
    assert AuditLog.objects.filter(what="rider.online").exists()

    off = api(ready_rider).post("/api/rider/offline")
    assert off.json()["online"] is False


def test_cash_on_hand_is_never_negative(api, ready_rider, sent_sms) -> None:
    approve(api, ready_rider)

    response = api(ready_rider).post(
        "/api/rider/online", {"cash_on_hand": "-1.00"}, format="json"
    )
    assert response.status_code == 400


@pytest.mark.parametrize("role", ["customer", "merchant"])
def test_rider_endpoints_are_for_riders(api, set_settings, role) -> None:
    assert api(make_user(role)).get(ME_URL).status_code == 403


def test_rider_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema[SIGNUP_URL]["POST"] is not None
    assert schema["/api/rider/online"]["POST"] is not None
    assert schema["/api/admin/riders"]["GET"] is not None


def test_license_and_selfie_are_compressed(api, customer, area) -> None:
    """G1: the license keeps the document size, the selfie is smaller."""
    from riders.models import Rider

    api(customer).post(SIGNUP_URL, {"area": area.pk, "name": "Ana"}, format="json")
    for kind in ("license", "selfie"):
        reply = api(customer).post(
            f"/api/rider/photos/{kind}", {"photo": upload()}, format="multipart"
        )
        assert reply.status_code == 200, reply.content
    rider = Rider.objects.get(user=customer)
    assert rider.license_photo.size <= 350 * 1024
    assert rider.selfie.size <= 120 * 1024
