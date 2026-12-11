"""Proof-of-pickup photo (R2).

After the shop confirms the cash, the rider takes a photo of the order:
POST /api/rider/orders/{id}/pickup-photo (own task, status with_rider, an
image of at most pickup_photo_max_mb). It is kept in private storage and
audited. Collect and Delivered are refused (409 pickup_photo_required) until
it exists. Admins and the shop can open it; it shows on the admin timeline.
"""

from __future__ import annotations

import io

import pytest

from .conftest import make_user


def photo(kind="JPEG", name="order.jpg", size=(800, 600)):
    from django.core.files.uploadedfile import SimpleUploadedFile
    from PIL import Image

    data = io.BytesIO()
    Image.new("RGB", size, (120, 80, 40)).save(data, kind)
    return SimpleUploadedFile(name, data.getvalue())


@pytest.fixture
def handed_over(flow, set_settings):
    """The rider paid the shop and the shop confirmed: with_rider."""
    from riders.delivery import pay_shop, shop_received

    set_settings(pickup_photo_max_mb=5)
    order, rider, shop = flow["order"], flow["rider"], flow["shop"]
    pay_shop(order.pk, rider)
    shop_received(order.pk, by=shop.owner)
    order.refresh_from_db()
    assert order.status == "with_rider"
    return flow


def url(order) -> str:
    return f"/api/rider/orders/{order.pk}/pickup-photo"


def test_collect_waits_for_the_photo(api, handed_over) -> None:
    order, rider = handed_over["order"], handed_over["rider"]
    collect = f"/api/rider/orders/{order.pk}/collect"

    refused = api(rider.user).post(
        collect, {"amount_received": "1000.00"}, format="json"
    )
    assert refused.status_code == 409
    assert refused.json()["code"] == "pickup_photo_required"

    uploaded = api(rider.user).post(url(order), {"photo": photo()}, format="multipart")
    assert uploaded.status_code == 200, uploaded.content
    assert uploaded.json()["has_pickup_photo"] is True

    done = api(rider.user).post(collect, {"amount_received": "1000.00"}, format="json")
    assert done.status_code == 200, done.content


def test_the_photo_is_private_and_audited(api, handed_over) -> None:
    from audit.models import AuditLog
    from riders.models import PickupPhoto

    order, rider = handed_over["order"], handed_over["rider"]
    api(rider.user).post(url(order), {"photo": photo()}, format="multipart")

    saved = PickupPhoto.objects.get(order=order)
    assert saved.rider == rider
    from django.conf import settings
    from django.core.files.storage import storages

    assert saved.image.storage is storages["private"]
    # The private folder, never the public media Caddy serves.
    assert saved.image.storage.location == str(settings.PRIVATE_MEDIA_ROOT)
    assert saved.image.storage.location != str(settings.MEDIA_ROOT)
    assert AuditLog.objects.filter(what="order.pickup_photo_added").exists()


def test_only_the_riders_own_task_after_handover(api, flow, set_settings) -> None:
    set_settings(pickup_photo_max_mb=5)
    order, rider = flow["order"], flow["rider"]

    # Still ready (the shop has not confirmed the cash): too early.
    early = api(rider.user).post(url(order), {"photo": photo()}, format="multipart")
    assert early.status_code == 409

    other = make_user("rider")
    from riders.models import Rider

    Rider.objects.create(user=other, area=rider.area, status="approved")
    assert (
        api(other).post(url(order), {"photo": photo()}, format="multipart").status_code
        == 404
    )


def test_type_and_size(api, handed_over, set_settings) -> None:
    from django.core.files.uploadedfile import SimpleUploadedFile

    order, rider = handed_over["order"], handed_over["rider"]
    fake = SimpleUploadedFile("order.jpg", b"not a photo" * 20)
    assert (
        api(rider.user)
        .post(url(order), {"photo": fake}, format="multipart")
        .status_code
        == 400
    )

    set_settings(pickup_photo_max_mb=0)
    big = api(rider.user).post(url(order), {"photo": photo()}, format="multipart")
    assert big.status_code == 400
    assert big.json()["code"] == "photo_too_large"


def test_admin_and_shop_can_open_it(api, handed_over) -> None:
    order, rider, shop = handed_over["order"], handed_over["rider"], handed_over["shop"]
    api(rider.user).post(url(order), {"photo": photo()}, format="multipart")

    admin = make_user("admin")
    timeline = api(admin).get(f"/api/admin/orders/{order.pk}").json()
    assert timeline["has_pickup_photo"] is True

    for who, path in (
        (admin, f"/api/admin/orders/{order.pk}/pickup-photo"),
        (shop.owner, f"/api/merchant/orders/{order.pk}/pickup-photo"),
    ):
        reply = api(who).get(path)
        assert reply.status_code == 200
        assert reply["Content-Type"].startswith("image/")
        assert "no-store" in reply["Cache-Control"]

    stranger = make_user("customer")
    assert (
        api(stranger).get(f"/api/admin/orders/{order.pk}/pickup-photo").status_code
        == 403
    )


def test_the_task_says_whether_the_photo_is_done(api, handed_over) -> None:
    order, rider = handed_over["order"], handed_over["rider"]

    before = api(rider.user).get("/api/rider/task").json()["order"]
    assert before["has_pickup_photo"] is False
    api(rider.user).post(url(order), {"photo": photo()}, format="multipart")
    after = api(rider.user).get("/api/rider/task").json()["order"]
    assert after["has_pickup_photo"] is True


def test_the_setting_is_described(set_settings) -> None:
    from settings_store.descriptions import DESCRIPTIONS

    assert "pickup_photo_max_mb" in DESCRIPTIONS


def test_old_proof_photos_are_deleted(flow, set_settings) -> None:
    """G1: pickup photos are deleted after proof_photo_keep_days unless the
    order has an open complaint."""
    from datetime import timedelta

    from django.utils import timezone

    from riders.models import PickupPhoto
    from riders.tasks import delete_old_proof_photos

    from .conftest import take_pickup_photo

    set_settings(proof_photo_keep_days=90)
    take_pickup_photo(flow)
    photo = PickupPhoto.objects.get(order=flow["order"])
    name = photo.image.name

    assert delete_old_proof_photos(now=timezone.now() + timedelta(days=30)) == 0
    # UI11-3: the helper also takes the delivery photo; both go.
    assert delete_old_proof_photos(now=timezone.now() + timedelta(days=91)) == 2
    photo.refresh_from_db()
    assert not photo.image
    assert not photo.image.storage.exists(name)


def test_every_open_of_the_pickup_photo_is_audited(api, flow, set_settings) -> None:
    """A5: admins and the shop opening the proof photo are audited."""
    from audit.models import AuditLog
    from catalog.tests.factories import make_user

    from .conftest import take_pickup_photo

    take_pickup_photo(flow)
    order = flow["order"]
    admin = make_user("admin")

    reply = api(admin).get(f"/api/admin/orders/{order.pk}/pickup-photo")
    assert reply.status_code == 200
    assert reply["X-Content-Type-Options"] == "nosniff"
    owner = flow["shop"].owner
    assert (
        api(owner).get(f"/api/merchant/orders/{order.pk}/pickup-photo").status_code
        == 200
    )

    viewers = set(
        AuditLog.objects.filter(
            what="order.pickup_photo_viewed", target_id=str(order.pk)
        ).values_list("who_id", flat=True)
    )
    assert viewers == {admin.pk, owner.pk}
