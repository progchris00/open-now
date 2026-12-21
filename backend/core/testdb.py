"""The tests' own database (GitHub issue #4).

config.test_settings uses "<POSTGRES_DB>_test" (or POSTGRES_TEST_DB) and
calls ensure_database() so it exists before the conftests migrate it. The
PostGIS backend adds the postgis extension itself on the first migrate.
Tests still run inside a rolled-back transaction; the separate database
keeps them apart from the rows of the running app (e2e runs, manual use).
"""

from __future__ import annotations

import psycopg
from psycopg import sql


def _maintenance(database: dict) -> psycopg.Connection:
    return psycopg.connect(
        dbname="postgres",
        user=database["USER"],
        password=database["PASSWORD"],
        host=database["HOST"],
        port=database["PORT"],
        autocommit=True,
        connect_timeout=5,
    )


def database_exists(database: dict) -> bool:
    with _maintenance(database) as connection:
        row = connection.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", [database["NAME"]]
        ).fetchone()
    return row is not None


def ensure_database(database: dict) -> None:
    """Create the database when it is missing. Quiet when the server can't
    be reached (e.g. only importing settings); Django reports it later."""
    try:
        if database_exists(database):
            return
        with _maintenance(database) as connection:
            connection.execute(
                sql.SQL("CREATE DATABASE {}").format(sql.Identifier(database["NAME"]))
            )
    except psycopg.errors.DuplicateDatabase:
        pass  # another test process created it first
    except psycopg.OperationalError:
        pass
