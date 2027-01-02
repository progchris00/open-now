"""G1: re-encode stored images with their profile; prints the space saved.

    python manage.py compress_images [--dry-run]

Safe to run twice: a file already within its target is left alone.
"""

from __future__ import annotations

from django.core.files.base import File
from django.core.management.base import BaseCommand

from core.images import PROFILES, ImageError, compress

FIELDS = [
    ("catalog", "Product", "photo", "photo"),
    ("catalog", "Shop", "photo", "photo"),
    ("catalog", "Shop", "id_photo", "document"),
    ("riders", "Rider", "license_photo", "document"),
    ("riders", "Rider", "selfie", "selfie"),
    ("riders", "PickupPhoto", "image", "proof"),
]


class Command(BaseCommand):
    help = "Compress stored images to their G1 profile."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, dry_run=False, **options):
        from django.apps import apps

        before = after = count = 0
        for app, model, field_name, profile in FIELDS:
            target = PROFILES[profile].target_kb * 1024
            for row in apps.get_model(app, model).objects.exclude(**{field_name: ""}):
                field = getattr(row, field_name)
                try:
                    size = field.size
                    if size <= target:
                        continue
                    with field.open("rb") as handle:
                        content, extension = compress(
                            File(handle), profile, max_mb=1000
                        )
                except ImageError, OSError:
                    continue
                count += 1
                before += size
                after += content.size
                if not dry_run:
                    old = field.name
                    stem = old.rsplit("/", 1)[-1].rsplit(".", 1)[0]
                    field.save(f"{stem}{extension}", content, save=True)
                    if field.name != old:
                        field.storage.delete(old)
        saved = (before - after) // 1024
        verb = "Would compress" if dry_run else "Compressed"
        self.stdout.write(f"{verb} {count} images, saving {saved} KB.")
