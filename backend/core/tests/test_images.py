"""G1: one image pipeline. Every upload is checked, made upright, stripped of
its metadata and compressed to its profile's target size."""

from __future__ import annotations

import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image

from core.images import PROFILES, ImageError, compress


def upload(size=(3000, 2000), kind="JPEG", noisy=True, exif=None, mode="RGB"):
    picture = (
        Image.effect_noise(size, 80).convert(mode)
        if noisy
        else Image.new(mode, size, 128)
    )
    out = io.BytesIO()
    options = {"exif": exif} if exif else {}
    picture.save(out, kind, quality=98, **options)
    return SimpleUploadedFile(f"x.{kind.lower()}", out.getvalue())


@pytest.mark.parametrize("profile", ["photo", "document", "selfie", "proof", "qr"])
def test_each_profile_fits_its_target(profile) -> None:
    # A QR is flat black and white; noise stands in for camera photos.
    content, extension = compress(upload(noisy=profile != "qr"), profile, max_mb=20)
    spec = PROFILES[profile]
    assert len(content.read()) <= spec.target_kb * 1024
    content.seek(0)
    with Image.open(content) as stored:
        assert max(stored.size) <= spec.max_side
        assert stored.format == spec.format
    assert extension == spec.extension


def test_metadata_with_location_is_removed() -> None:
    exif = Image.Exif()
    exif[0x8825] = {1: "N", 2: (14.0, 35.0, 0.0)}  # GPS block
    exif[0x0112] = 1
    content, _ = compress(upload((800, 600), exif=exif.tobytes()), "document", max_mb=5)
    with Image.open(content) as stored:
        assert 0x8825 not in stored.getexif()


def test_sideways_photo_is_turned_upright() -> None:
    exif = Image.Exif()
    exif[0x0112] = 6  # rotated 90 degrees
    content, _ = compress(
        upload((400, 200), noisy=False, exif=exif.tobytes()), "proof", max_mb=5
    )
    with Image.open(content) as stored:
        assert stored.size == (200, 400)


def test_not_an_image_is_refused() -> None:
    fake = SimpleUploadedFile("x.jpg", b"\xff\xd8\xff\xe0" + b"0" * 100)
    with pytest.raises(ImageError) as error:
        compress(fake, "photo", max_mb=5)
    assert error.value.code == "invalid_photo"


def test_raw_upload_limit() -> None:
    with pytest.raises(ImageError) as error:
        compress(upload(), "photo", max_mb=0)
    assert error.value.code == "photo_too_large"


def test_qr_stays_lossless_black_and_white() -> None:
    qr = Image.new("L", (400, 400), 255)
    for x in range(0, 400, 40):
        for y in range(0, 400, 40):
            if (x + y) // 40 % 2:
                qr.paste(0, (x, y, x + 40, y + 40))
    out = io.BytesIO()
    qr.save(out, "PNG")
    content, extension = compress(
        SimpleUploadedFile("qr.png", out.getvalue()), "qr", max_mb=5
    )
    assert extension == ".png"
    with Image.open(content) as stored:
        assert set(stored.convert("L").getdata()) == {0, 255}


def test_document_stays_readable_size() -> None:
    content, _ = compress(upload((4000, 3000), noisy=False), "document", max_mb=20)
    with Image.open(content) as stored:
        assert max(stored.size) == 1600
