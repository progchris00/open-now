"""Merchant signs up with shop details and a valid ID (S2-03.1).

Rules:
- A signed-in customer (a verified phone) becomes a merchant by signing up a
  shop: name, category, area, barangay, street, landmark and location. The
  shop waits for approval; the response says how soon (approval_target_days).
- One shop per merchant. Riders and admins cannot sign up a shop.
- The valid-ID photo (JPEG, PNG or WebP, at most id_photo_max_mb) is stored
  in private storage that is never served publicly. A shop cannot be
  approved without it.
- Approving the shop (by an admin, S3-19) texts the merchant.
- GET /api/merchant/shop returns the merchant's own shop.
"""

from __future__ import annotations

from io import BytesIO

import pytest

from .conftest import make_shop, make_user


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

SHOP_URL = "/api/merchant/shop"
PHOTO_URL = "/api/merchant/shop/id-photo"


def shop_body(area, food, **extra):
    return {
        "name": "Lola's Kitchen",
        "category": food.slug,
        "area": area.pk,
        "barangay": "Poblacion",
        "street": "Rizal St.",
        "landmark": "Beside the chapel",
        "lat": area.center.y,
        "lng": area.center.x,
        **extra,
    }


def upload(content: bytes, name="id.jpg"):
    file = BytesIO(content)
    file.name = name
    return {"photo": file}


@pytest.fixture
def customer(set_settings):
    return make_user("customer")


@pytest.fixture
def sent_sms(monkeypatch):
    sent: list[dict] = []
    from shops import services

    monkeypatch.setattr(services, "queue_sms", lambda **kwargs: sent.append(kwargs))
    return sent


def test_signup_creates_pending_shop(api, customer, area, food, set_settings) -> None:
    from catalog.models import Shop

    set_settings(approval_target_days=1)
    response = api(customer).post(SHOP_URL, shop_body(area, food), format="json")

    assert response.status_code == 201, response.content
    body = response.json()
    assert body["status"] == "pending"
    assert body["approval_target_days"] == 1
    assert body["has_id_photo"] is False
    shop = Shop.objects.get(pk=body["id"])
    assert shop.owner == customer
    assert shop.location.y == pytest.approx(area.center.y)
    customer.account.refresh_from_db()
    assert customer.account.role == "merchant"


def test_signup_is_audited(api, customer, area, food) -> None:
    from audit.models import AuditLog

    body = api(customer).post(SHOP_URL, shop_body(area, food), format="json").json()

    assert AuditLog.objects.filter(
        what="shop.signed_up", target_id=str(body["id"])
    ).exists()


def test_landmark_and_name_required(api, customer, area, food) -> None:
    response = api(customer).post(
        SHOP_URL, shop_body(area, food, landmark="", name=""), format="json"
    )

    assert response.status_code == 400
    assert {"landmark", "name"} <= set(response.json())


def test_one_shop_per_merchant(api, set_settings, area, food) -> None:
    merchant = make_user("merchant")
    make_shop(area, food, owner=merchant)

    response = api(merchant).post(SHOP_URL, shop_body(area, food), format="json")
    assert response.status_code == 409


@pytest.mark.parametrize("role", ["rider", "admin"])
def test_other_roles_cannot_sign_up(api, set_settings, area, food, role) -> None:
    response = api(make_user(role)).post(SHOP_URL, shop_body(area, food), format="json")

    assert response.status_code == 403


def test_anonymous_cannot_sign_up(api, area, food) -> None:
    assert api().post(SHOP_URL, shop_body(area, food), format="json").status_code == 403


def test_id_photo_stored_private(api, customer, area, food) -> None:
    from django.conf import settings

    from catalog.models import Shop

    shop_id = (
        api(customer).post(SHOP_URL, shop_body(area, food), format="json").json()["id"]
    )
    response = api(customer).post(PHOTO_URL, upload(JPEG), format="multipart")

    assert response.status_code == 200, response.content
    assert response.json()["has_id_photo"] is True
    shop = Shop.objects.get(pk=shop_id)
    assert shop.id_photo.storage.location == str(settings.PRIVATE_MEDIA_ROOT)
    assert "shop-ids" not in response.content.decode()
    shop.id_photo.delete(save=False)


def test_id_photo_must_be_an_image(api, customer, area, food) -> None:
    api(customer).post(SHOP_URL, shop_body(area, food), format="json")

    response = api(customer).post(
        PHOTO_URL, upload(b"%PDF-1.4 not an image", "id.pdf"), format="multipart"
    )
    assert response.status_code == 400


def test_id_photo_size_limit_from_settings(
    api, customer, area, food, set_settings
) -> None:
    set_settings(id_photo_max_mb=1)
    api(customer).post(SHOP_URL, shop_body(area, food), format="json")

    big = PNG + b"0" * (1024 * 1024)
    response = api(customer).post(PHOTO_URL, upload(big, "id.png"), format="multipart")
    assert response.status_code == 400


def test_id_photo_needs_a_shop_first(api, set_settings) -> None:
    response = api(make_user("merchant")).post(
        PHOTO_URL, upload(JPEG), format="multipart"
    )

    assert response.status_code == 404


def test_customer_without_shop_cannot_upload(api, customer) -> None:
    assert (
        api(customer).post(PHOTO_URL, upload(JPEG), format="multipart").status_code
        == 403
    )


def test_id_photo_required_for_approval(set_settings, area, food, sent_sms) -> None:
    from shops.services import ApprovalError, approve_shop

    shop = make_shop(area, food, status="pending")
    admin = make_user("admin")

    with pytest.raises(ApprovalError):
        approve_shop(shop, by=admin)


def test_approval_sends_sms(set_settings, area, food, sent_sms) -> None:
    from django.core.files.base import ContentFile

    from audit.models import AuditLog
    from shops.services import approve_shop

    shop = make_shop(area, food, status="pending")
    shop.id_photo.save("id.jpg", ContentFile(JPEG), save=True)
    admin = make_user("admin")
    from catalog.models import ShopDocument

    for kind in ("owner_id", "dti"):
        ShopDocument.objects.create(
            shop=shop, kind=kind, file="x.jpg", status="approved"
        )

    approve_shop(shop, by=admin)

    shop.refresh_from_db()
    assert shop.status == "approved"
    assert sent_sms[0]["to"] == shop.owner.account.mobile
    assert "approved" in sent_sms[0]["message"]
    assert AuditLog.objects.filter(
        what="shop.approved", target_id=str(shop.pk)
    ).exists()
    shop.id_photo.delete(save=False)


def test_merchant_reads_own_shop(api, set_settings, area, food) -> None:
    merchant = make_user("merchant")
    shop = make_shop(area, food, owner=merchant)

    response = api(merchant).get(SHOP_URL)

    assert response.status_code == 200
    assert response.json()["id"] == shop.pk
    assert response.json()["status"] == "approved"


def test_merchant_without_shop_gets_404(api, set_settings) -> None:
    assert api(make_user("merchant")).get(SHOP_URL).status_code == 404


def test_shop_endpoints_are_in_the_contract(set_settings) -> None:
    import schemathesis
    from django.core.wsgi import get_wsgi_application

    schema = schemathesis.openapi.from_wsgi(
        "/api/schema/?format=json", get_wsgi_application()
    )
    assert schema[SHOP_URL]["POST"] is not None
    assert schema[PHOTO_URL]["POST"] is not None


def test_id_photo_is_compressed_and_stripped(api, customer, area, food) -> None:
    """G1: the owner's ID is stored as a readable JPEG of at most 350 KB."""
    from PIL import Image

    from catalog.models import Shop

    shop_id = (
        api(customer).post(SHOP_URL, shop_body(area, food), format="json").json()["id"]
    )
    response = api(customer).post(PHOTO_URL, upload(JPEG), format="multipart")

    assert response.status_code == 200, response.content
    shop = Shop.objects.get(pk=shop_id)
    assert shop.id_photo.size <= 350 * 1024
    with shop.id_photo.open("rb") as stored, Image.open(stored) as picture:
        assert picture.format == "JPEG"
        assert max(picture.size) == 1600


def test_the_area_comes_from_the_pin(api, customer, food, set_settings) -> None:
    """A3: the shop's area is decided by its map pin, not picked."""
    from django.contrib.gis.geos import Point

    from catalog.models import Shop
    from catalog.tests.factories import make_area

    lonely = make_area(center=Point(125.5, 7.5, srid=4326), radius_km=5)
    body = shop_body(lonely, food)
    del body["area"]

    reply = api(customer).post(SHOP_URL, body, format="json")

    assert reply.status_code == 201, reply.content
    assert Shop.objects.get(pk=reply.json()["id"]).area == lonely


def test_a_pin_outside_every_area_is_refused(api, customer, food, area) -> None:
    body = shop_body(area, food, lat=0.0, lng=0.0)
    del body["area"]

    reply = api(customer).post(SHOP_URL, body, format="json")

    assert reply.status_code == 400
    assert reply.json()["code"] == "outside_service_area"


def test_a_pin_outside_the_chosen_area_is_refused(api, customer, food, area) -> None:
    reply = api(customer).post(
        SHOP_URL, shop_body(area, food, lat=area.center.y + 1), format="json"
    )

    assert reply.status_code == 400
    assert reply.json()["code"] == "outside_service_area"
