"""G1: one image pipeline for every upload.

Each upload is opened with Pillow (so it really is an image), refused if it
is a decompression bomb, turned upright from its EXIF data, stripped of all
metadata (GPS), resized to its profile's longest side and re-encoded. If it
is still over the profile's target, the quality and then the size are
lowered step by step; if it still cannot fit it is refused. Re-encoding also
drops anything hidden in the file. Sizes are explained in
docs/decisions/0004-image-sizes.md.
"""

from __future__ import annotations

import io
from dataclasses import dataclass

from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

# Pillow refuses images above this many pixels (decompression bombs).
Image.MAX_IMAGE_PIXELS = 40_000_000

ACCEPTED = {"JPEG", "PNG", "WEBP", "MPO"}
MIN_QUALITY = 60
MIN_SIDE = 480


@dataclass(frozen=True)
class Profile:
    max_side: int
    format: str  # JPEG | WEBP | PNG
    quality: int
    target_kb: int
    extension: str


PROFILES: dict[str, Profile] = {
    "photo": Profile(1200, "WEBP", 80, 200, ".webp"),
    "document": Profile(1600, "JPEG", 82, 350, ".jpg"),
    "selfie": Profile(800, "JPEG", 80, 120, ".jpg"),
    "proof": Profile(1280, "JPEG", 75, 250, ".jpg"),
    # Never lossy: JPEG artefacts can make a QR unscannable.
    "qr": Profile(1000, "PNG", 100, 150, ".png"),
}


class ImageError(Exception):
    """code: photo_too_large | invalid_photo"""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _open(upload) -> Image.Image:
    try:
        upload.seek(0)
        with Image.open(upload) as image:
            if image.format not in ACCEPTED:
                raise ImageError("invalid_photo", "Upload a photo (JPEG, PNG or WebP).")
            image.load()
            return ImageOps.exif_transpose(image)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ImageError(
            "invalid_photo", "Upload a photo (JPEG, PNG or WebP)."
        ) from error


def _encode(picture: Image.Image, spec: Profile, quality: int) -> bytes:
    out = io.BytesIO()
    if spec.format == "PNG":
        picture.save(out, "PNG", optimize=True)
    else:
        picture.save(out, spec.format, quality=quality, optimize=True)
    return out.getvalue()


def compress(upload, profile: str, *, max_mb: float) -> tuple[ContentFile, str]:
    """The upload checked and compressed for the profile, with its extension."""
    spec = PROFILES[profile]
    if upload.size > max_mb * 1024 * 1024:
        raise ImageError("photo_too_large", "The photo is too large.")
    picture = _open(upload)
    if spec.format == "PNG":
        picture = picture.convert("L")
    elif picture.mode not in ("RGB", "L"):
        picture = picture.convert("RGB")
    resample = (
        Image.Resampling.NEAREST if spec.format == "PNG" else Image.Resampling.LANCZOS
    )
    picture.thumbnail((spec.max_side, spec.max_side), resample)

    limit = spec.target_kb * 1024
    quality = spec.quality
    data = _encode(picture, spec, quality)
    while len(data) > limit:
        if spec.format != "PNG" and quality > MIN_QUALITY:
            quality = max(MIN_QUALITY, quality - 5)
        elif max(picture.size) > MIN_SIDE:
            width, height = picture.size
            picture = picture.resize(
                (max(1, int(width * 0.85)), max(1, int(height * 0.85))),
                resample,
            )
        else:
            raise ImageError("photo_too_large", "The photo is too large.")
        data = _encode(picture, spec, quality)
    return ContentFile(data), spec.extension
