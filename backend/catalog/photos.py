"""Product and shop photos (M3).

A merchant uploads a JPEG, PNG or WebP of at most product_photo_max_mb. It is
checked by opening it with Pillow (not by its name or content type), turned
upright from its EXIF data, resized to at most MAX_SIDE px on its longest
side and saved again, which also drops the camera's metadata (GPS). Photos go
to public media; ID photos stay in private storage (shops.services).
"""

from __future__ import annotations

import io

from django.core.files.base import ContentFile
from django.core.files.uploadedfile import UploadedFile
from PIL import Image, ImageOps, UnidentifiedImageError

from audit.log import record
from settings_store.cache import get_setting

from .models import Product, Shop

MAX_SIDE = 1200
FORMATS = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}
# Pillow refuses images above this many pixels (decompression bombs).
Image.MAX_IMAGE_PIXELS = 40_000_000


class PhotoError(Exception):
    """code: photo_too_large | invalid_photo"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def prepared(
    upload: UploadedFile, limit_setting: str = "product_photo_max_mb"
) -> tuple[ContentFile, str]:
    """The upload checked and resized, with its file extension."""
    limit = int(get_setting(limit_setting)) * 1024 * 1024
    if upload.size > limit:
        raise PhotoError("photo_too_large", "The photo is too large.")
    try:
        with Image.open(upload) as image:
            kind = image.format
            if kind not in FORMATS:
                raise PhotoError("invalid_photo", "Upload a photo (JPEG, PNG or WebP).")
            image.load()
            picture = ImageOps.exif_transpose(image)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise PhotoError(
            "invalid_photo", "Upload a photo (JPEG, PNG or WebP)."
        ) from error

    picture.thumbnail((MAX_SIDE, MAX_SIDE))
    if kind == "JPEG" and picture.mode not in ("RGB", "L"):
        picture = picture.convert("RGB")
    out = io.BytesIO()
    options = {"quality": 85, "optimize": True} if kind in ("JPEG", "WEBP") else {}
    picture.save(out, kind, **options)
    return ContentFile(out.getvalue()), FORMATS[kind]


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
