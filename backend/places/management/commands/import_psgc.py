"""Refresh the PSGC places: `manage.py import_psgc [--file psgc.json.gz]`.

The bundled file is loaded by the migration; run this after replacing it with
a newer PSGC release (quarterly). It adds, renames and marks dropped places
inactive, and prints what changed.
"""

from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction

from places.loader import DATA, load


class Command(BaseCommand):
    help = "Load or refresh the Philippine places (PSGC)."

    def add_arguments(self, parser) -> None:
        parser.add_argument("--file", default=str(DATA))

    def handle(self, *args, **options) -> None:
        with transaction.atomic():
            report = load(path=Path(options["file"]))
        for level, counts in report.items():
            self.stdout.write(
                f"{level}: {counts['added']} added, {counts['changed']} changed, "
                f"{counts['inactive']} no longer listed"
            )
