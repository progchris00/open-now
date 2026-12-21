"""The team's git rules are written down (audit R2).

develop's history on GitHub was rewritten once (same files, new commit
ids), which broke every local clone's `git pull`. CONTRIBUTING.md says how
to sync a clone safely and how the owner protects develop and main.
"""

from __future__ import annotations

from pathlib import Path

GUIDE = Path(__file__).resolve().parents[2] / "CONTRIBUTING.md"


def guide() -> str:
    return GUIDE.read_text(encoding="utf8")


def test_never_rewrite_shared_branches() -> None:
    text = guide()
    assert "Never force-push" in text
    assert "develop" in text and "main" in text


def test_how_to_sync_after_a_rewrite() -> None:
    text = guide()
    assert "git fetch origin" in text
    assert "git branch -f develop origin/develop" in text


def test_owner_protects_the_branches() -> None:
    text = guide()
    assert "Settings → Branches" in text or "Settings > Branches" in text
    assert "Allow force pushes" in text
