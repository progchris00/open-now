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


def test_ignore_list_entries_carry_a_reason_and_a_live_review_date():
    """Skips are for advisories with no fix yet: each says why and when to look again."""
    import re
    from datetime import date

    ignore = REPOSITORY / ".github/security-ignore.txt"
    for line in ignore.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        advisory, _, reason = line.partition("#")
        assert re.fullmatch(r"(CVE|GHSA|PYSEC)-[\w-]+", advisory.strip()), line
        assert "no fixed version" in reason.lower(), line
        review = re.search(r"review by (\d{4}-\d{2}-\d{2})", reason)
        assert review, line
        assert date.fromisoformat(review.group(1)) >= date.today(), (
            f"review date passed: {line}"
        )
