"""Test runs clean up after themselves (F2)."""

from __future__ import annotations

from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]


def test_playwright_runs_the_cleanup_after_every_run() -> None:
    config = (REPOSITORY / "e2e" / "playwright.config.ts").read_text(encoding="utf8")
    teardown = (REPOSITORY / "e2e" / "tests" / "teardown.ts").read_text(encoding="utf8")

    assert "globalTeardown" in config and "tests/teardown" in config
    assert "e2e_cleanup" in teardown


def test_the_load_test_cleans_up() -> None:
    script = (REPOSITORY / "load" / "run.sh").read_text(encoding="utf8")
    assert "e2e_cleanup" in script
