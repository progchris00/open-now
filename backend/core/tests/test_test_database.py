"""Tests run on their own database (GitHub issue #4).

config.test_settings points at "<POSTGRES_DB>_test" (or POSTGRES_TEST_DB)
and creates it when missing, so test rows (always rolled back) and the
rows of the running app (e2e runs, manual testing) never meet.
"""

from __future__ import annotations

import importlib
import os
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]


def test_settings_use_a_separate_database() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    test_settings = importlib.import_module("config.test_settings")
    app_name = os.getenv("POSTGRES_DB", "opennow")

    name = test_settings.DATABASES["default"]["NAME"]

    assert name == os.getenv("POSTGRES_TEST_DB", f"{app_name}_test")
    assert name != app_name


def test_the_test_database_exists() -> None:
    sys.path.insert(0, str(BACKEND_ROOT))
    from core.testdb import database_exists

    test_settings = importlib.import_module("config.test_settings")

    assert database_exists(test_settings.DATABASES["default"])
