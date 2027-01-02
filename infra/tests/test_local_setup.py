"""A busy port 5432 on the developer's machine is easy to get around (audit R6).

On Windows a local PostgreSQL often holds port 5432, and the database
container then can't publish there. POSTGRES_PORT (in .env) changes only
the port published on the developer's machine; inside the stack the
containers keep talking to db:5432, so nothing else changes.
"""

from __future__ import annotations

from pathlib import Path

import yaml

REPOSITORY = Path(__file__).resolve().parents[2]


class Loader(yaml.SafeLoader):
    pass


Loader.add_constructor("!reset", lambda loader, node: loader.construct_sequence(node))


def compose() -> dict:
    return yaml.load(
        (REPOSITORY / "compose.yaml").read_text(encoding="utf8"), Loader=Loader
    )


def test_the_host_port_is_configurable_and_local_only() -> None:
    assert compose()["services"]["db"]["ports"] == [
        "127.0.0.1:${POSTGRES_PORT:-5432}:5432"
    ]


def test_containers_always_use_the_database_port_inside_the_stack() -> None:
    backend = compose()["x-backend"]["environment"]
    assert str(backend["POSTGRES_PORT"]) == "5432"
    assert backend["POSTGRES_HOST"] == "db"


def test_env_example_explains_the_port() -> None:
    lines = (REPOSITORY / ".env.example").read_text(encoding="utf8").splitlines()
    index = next(i for i, line in enumerate(lines) if line.startswith("POSTGRES_PORT="))
    comment = " ".join(lines[max(0, index - 3) : index]).lower()
    assert "5432" in comment and "already" in comment


def test_readme_has_the_fix() -> None:
    readme = (REPOSITORY / "README.md").read_text(encoding="utf8")
    assert "Port 5432 is already in use" in readme
    assert "POSTGRES_PORT=55432" in readme
