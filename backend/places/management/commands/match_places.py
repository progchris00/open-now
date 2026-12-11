"""Match old free-text places to PSGC codes: `manage.py match_places`.

Safe to run again; it only fills rows with no place yet and lists the ones
it couldn't match (ambiguous or unknown names) so an admin can fix them.
"""

from django.core.management.base import BaseCommand

from places.matching import match_areas, match_rows


class Command(BaseCommand):
    help = "Match free-text barangays to PSGC places and list what didn't match."

    def handle(self, *args, **options) -> None:
        problems = match_areas() + match_rows()
        for line in problems:
            self.stdout.write(line)
        self.stdout.write(f"{len(problems)} could not be matched.")
