"""Product and shop photos (M3).

A merchant uploads a JPEG, PNG or WebP of at most product_photo_max_mb. It is
checked by opening it with Pillow (not by its name or content type), turned
upright from its EXIF data, resized to at most MAX_SIDE px on its longest
side and saved again, which also drops the camera's metadata (GPS). Photos go
to public media; ID photos stay in private storage (shops.services).
"""

from __future__ import annotations

from django.core.files.base import ContentFile
from django.core.files.uploadedfile import UploadedFile

from audit.log import record
from core.images import ImageError as PhotoError  # noqa: F401  (re-exported)
from core.images import compress
from settings_store.cache import get_setting

from .models import Product, Shop

MAX_SIDE = 1200


def prepared(
    upload: UploadedFile,
    limit_setting: str = "product_photo_max_mb",
    profile: str = "photo",
) -> tuple[ContentFile, str]:
    """The upload checked and compressed (G1: core.images), with its extension."""
    return compress(upload, profile, max_mb=float(get_setting(limit_setting)))


def _replace(field, name: str, upload: UploadedFile) -> None:
    content, extension = prepared(upload)
    old = field.name if field else None
    field.save(f"{name}{extension}", content, save=True)
    if old:
        field.storage.delete(old)


def _remove(field) -> bool:
    if not field:
        return False
    field.storage.delete(field.name)
    field.instance.__class__.objects.filter(pk=field.instance.pk).update(
        **{field.field.name: ""}
    )
    setattr(field.instance, field.field.name, "")
    return True


def set_product_photo(product: Product, upload: UploadedFile, *, by) -> Product:
    _replace(product.photo, f"product-{product.pk}", upload)
    record(who=by, what="product.photo_added", target=product)
    return product


def remove_product_photo(product: Product, *, by) -> Product:
    if _remove(product.photo):
        record(who=by, what="product.photo_removed", target=product)
    return product


def set_shop_photo(shop: Shop, upload: UploadedFile, *, by) -> Shop:
    _replace(shop.photo, f"shop-{shop.pk}", upload)
    record(who=by, what="shop.photo_added", target=shop)
    return shop


def remove_shop_photo(shop: Shop, *, by) -> Shop:
    if _remove(shop.photo):
        record(who=by, what="shop.photo_removed", target=shop)
    return shop
