"""UI30-1: every pull request is scanned for known security issues."""

from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
CI = (REPOSITORY / ".github/workflows/ci.yml").read_text(encoding="utf-8")
SCRIPT = REPOSITORY / ".github/workflows/scripts/security_scan.sh"


def test_ci_has_a_security_job_that_runs_the_scan():
    assert "\n  security:\n" in CI
    assert "security_scan.sh" in CI


def test_scan_covers_web_and_backend_production_packages():
    text = SCRIPT.read_text(encoding="utf-8")
    assert "audit --prod --audit-level high" in text
    assert "pip-audit" in text and "--no-dev" in text
    assert "security-ignore.txt" in text


def test_ignore_list_starts_empty():
    ignore = REPOSITORY / ".github/security-ignore.txt"
    lines = [
        line
        for line in ignore.read_text(encoding="utf-8").splitlines()
        if line.strip() and not line.startswith("#")
    ]
    assert lines == []
