"""Product and shop photos (M3).

- POST /api/merchant/products/{id}/photo and /api/merchant/shop/photo take a
  JPEG, PNG or WebP of at most product_photo_max_mb; it is resized to at most
  1200 px on its longest side and stored in public media (product-photos/,
  shop-photos/), never in the private storage used for ID photos.
- DELETE removes it. Only the owner: another shop's product answers 404.
- photo_url is public: the shop page, the area list and search show it.
"""

from __future__ import annotations

import io

import pytest

from .conftest import make_product, make_shop, make_user


@pytest.fixture(autouse=True)
def media(tmp_path, migrated_database):
    from django.test import override_settings

    with override_settings(MEDIA_ROOT=str(tmp_path)):
        yield tmp_path


@pytest.fixture
def merchant(set_settings):
    set_settings(product_photo_max_mb=3)
    return make_user("merchant")


@pytest.fixture
def shop(merchant, area, food):
    return make_shop(area, food, owner=merchant, name="Lola's Kitchen")


@pytest.fixture
def adobo(shop):
    return make_product(shop, "Chicken adobo", "250.00")


def image(size=(2400, 1200), kind="JPEG", name="photo.jpg"):
    from django.core.files.uploadedfile import SimpleUploadedFile
    from PIL import Image

    data = io.BytesIO()
    Image.new("RGB", size, (200, 120, 40)).save(data, kind)
    return SimpleUploadedFile(
        name, data.getvalue(), content_type=f"image/{kind.lower()}"
    )


def product_photo(product) -> str:
    return f"/api/merchant/products/{product.pk}/photo"


def test_upload_resizes_and_is_public(api, merchant, adobo) -> None:
    from PIL import Image

    reply = api(merchant).post(
        product_photo(adobo), {"photo": image()}, format="multipart"
    )

    assert reply.status_code == 200, reply.content
    url = reply.json()["photo_url"]
    assert url.startswith("/media/product-photos/")
    adobo.refresh_from_db()
    with Image.open(adobo.photo.path) as stored:
        assert max(stored.size) == 1200
    assert adobo.photo.storage.base_url == "/media/"


def test_png_and_webp_are_accepted(api, merchant, adobo) -> None:
    for kind, name in (("PNG", "a.png"), ("WEBP", "a.webp")):
        reply = api(merchant).post(
            product_photo(adobo),
            {"photo": image((300, 300), kind, name)},
            format="multipart",
        )
        assert reply.status_code == 200, reply.content


def test_not_an_image_is_refused(api, merchant, adobo) -> None:
    from django.core.files.uploadedfile import SimpleUploadedFile

    fake = SimpleUploadedFile("photo.jpg", b"not really a photo" * 10)
    reply = api(merchant).post(
        product_photo(adobo), {"photo": fake}, format="multipart"
    )

    assert reply.status_code == 400
    assert reply.json()["code"] == "invalid_photo"


def test_too_large_is_refused(api, merchant, adobo, set_settings) -> None:
    set_settings(product_photo_max_mb=0)

    reply = api(merchant).post(
        product_photo(adobo), {"photo": image()}, format="multipart"
    )

    assert reply.status_code == 400
    assert reply.json()["code"] == "photo_too_large"


def test_only_the_owner(api, adobo, area, food) -> None:
    other = make_user("merchant")
    make_shop(area, food, owner=other)

    assert (
        api(other)
        .post(product_photo(adobo), {"photo": image()}, format="multipart")
        .status_code
        == 404
    )
    assert (
        api(make_user("customer"))
        .post(product_photo(adobo), {"photo": image()}, format="multipart")
        .status_code
        == 403
    )


def test_remove(api, merchant, adobo) -> None:
    api(merchant).post(product_photo(adobo), {"photo": image()}, format="multipart")
    adobo.refresh_from_db()
    path = adobo.photo.path

    reply = api(merchant).delete(product_photo(adobo))

    assert reply.status_code == 200
    assert reply.json()["photo_url"] == ""
    import os

    assert not os.path.exists(path)


def test_customers_see_the_photos(api, merchant, shop, adobo, area) -> None:
    api(merchant).post(product_photo(adobo), {"photo": image()}, format="multipart")
    api(merchant).post(
        "/api/merchant/shop/photo", {"photo": image()}, format="multipart"
    )

    page = api().get(f"/api/shops/{shop.pk}").json()
    assert page["photo_url"].startswith("/media/shop-photos/")
    assert page["products"][0]["photo_url"].startswith("/media/product-photos/")

    listed = api().get("/api/shops", {"area": area.pk}).json()["shops"]
    assert listed[0]["photo_url"].startswith("/media/shop-photos/")

    found = api().get("/api/search", {"area": area.pk, "q": "adobo"}).json()
    assert found["products"][0]["photo_url"].startswith("/media/product-photos/")


def test_shop_photo_upload_and_remove(api, merchant, shop) -> None:
    from audit.models import AuditLog

    added = api(merchant).post(
        "/api/merchant/shop/photo", {"photo": image()}, format="multipart"
    )
    assert added.status_code == 200, added.content
    assert added.json()["photo_url"].startswith("/media/shop-photos/")

    removed = api(merchant).delete("/api/merchant/shop/photo")
    assert removed.json()["photo_url"] == ""
    assert AuditLog.objects.filter(what="shop.photo_added").exists()
    assert AuditLog.objects.filter(what="shop.photo_removed").exists()


def test_the_setting_is_described() -> None:
    from settings_store.descriptions import DESCRIPTIONS

    assert "product_photo_max_mb" in DESCRIPTIONS


def test_compress_images_command(adobo, media) -> None:
    """G1: photos stored before the pipeline are compressed; a second run
    finds nothing left to do."""
    from django.core.files.base import ContentFile
    from django.core.management import call_command
    from PIL import Image

    data = io.BytesIO()
    Image.effect_noise((1100, 1100), 90).convert("RGB").save(data, "PNG")
    adobo.photo.save("old.png", ContentFile(data.getvalue()), save=True)

    out = io.StringIO()
    call_command("compress_images", "--dry-run", stdout=out)
    assert "Would compress 1 images" in out.getvalue()
    call_command("compress_images", stdout=io.StringIO())
    adobo.refresh_from_db()
    assert adobo.photo.name.endswith(".webp")
    assert adobo.photo.size <= 200 * 1024
    again = io.StringIO()
    call_command("compress_images", stdout=again)
    assert "Compressed 0 images" in again.getvalue()
