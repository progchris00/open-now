"""The README walks a new developer from a fresh clone to signed in.

One "Local setup" section, in order: copy .env.example to .env (PowerShell
and bash), adjust it, start the stack, seed the demo users, sign in as each
role.
"""

from __future__ import annotations

from pathlib import Path

README = (Path(__file__).resolve().parents[2] / "README.md").read_text(encoding="utf8")


def section() -> str:
    start = README.index("## Local setup")
    end = README.find("\n## ", start + 1)
    return README[start : end if end != -1 else None]


def test_steps_are_in_order() -> None:
    text = section()
    steps = [
        "Copy-Item .env.example .env",
        "cp .env.example .env",
        "docker compose up --build",
        "python manage.py seed_demo",
        "/admin/login",
    ]
    positions = [text.index(step) for step in steps]
    assert positions == sorted(positions)


def test_every_demo_role_is_listed() -> None:
    text = section()
    for number in ("+639980000001", "+639980000002", "+639980000005", "+639980000009"):
        assert number in text


def test_env_file_is_never_committed() -> None:
    assert "never commit" in section().lower()
