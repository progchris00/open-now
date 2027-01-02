"""The database image: PostgreSQL 18 with a working PostGIS.

Alpine's postgis package moved to PostgreSQL 19, which broke the db image
build; the image now comes from postgis/postgis built for PostgreSQL 18.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]


def configure_django() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

    import django

    django.setup()


def test_postgresql_18_with_postgis() -> None:
    configure_django()
    from django.db import connection

    with connection.cursor() as cursor:
        cursor.execute("SHOW server_version_num")
        version = int(cursor.fetchone()[0])
        cursor.execute("SELECT PostGIS_Lib_Version()")
        postgis = cursor.fetchone()[0]
        cursor.execute(
            "SELECT ST_DistanceSphere("
            "ST_MakePoint(122.36, 11.7), ST_MakePoint(122.37, 11.7))"
        )
        metres = cursor.fetchone()[0]

    assert version // 10000 == 18
    assert postgis.startswith("3.")
    assert 1000 < metres < 1200
