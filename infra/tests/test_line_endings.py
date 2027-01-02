"""Shell scripts keep LF line endings on every checkout (audit R1).

With core.autocrlf=true (the Windows default) git turned the scripts into
CRLF, and `set -eu` then failed with "Illegal option -". .gitattributes
pins shell scripts to LF.
"""

from __future__ import annotations

from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
SCRIPTS = sorted(
    path
    for path in REPOSITORY.rglob("*.sh")
    if "node_modules" not in path.parts and ".venv" not in path.parts
)


def test_gitattributes_pins_shell_scripts_to_lf() -> None:
    rules = (REPOSITORY / ".gitattributes").read_text(encoding="utf8").split("\n")

    assert "*.sh text eol=lf" in [rule.strip() for rule in rules]


def test_shell_scripts_have_no_crlf() -> None:
    assert SCRIPTS, "expected the deploy and load scripts"
    broken = [
        str(path.relative_to(REPOSITORY))
        for path in SCRIPTS
        if b"\r\n" in path.read_bytes()
    ]

    assert broken == []
