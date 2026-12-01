"""Deploy and rollback on the server (S1-03.2).

infra/deploy/deploy.sh <ref> (run over SSH by the deploy workflow):
checks out the ref, builds the images tagged with the release, starts them
and waits for /api/health. The release is recorded in .release and the one
before in .previous_release; its images stay on the server. If the health
check fails, it rolls back by itself and exits non-zero.

infra/deploy/rollback.sh: starts the previous release's images again
(no build) and swaps the two records.

The tests stand in for git, docker and curl with small scripts that log
their calls.
"""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

import pytest

REPOSITORY = Path(__file__).resolve().parents[2]
DEPLOY = REPOSITORY / "infra" / "deploy"

pytestmark = pytest.mark.skipif(
    shutil.which("sh") is None, reason="needs a POSIX shell"
)

STUB = """#!/bin/sh
echo "{name} OPENOW_RELEASE=${{OPENOW_RELEASE:-}} $*" >> "$STUB_LOG"
{extra}
exit 0
"""


@pytest.fixture
def server(tmp_path: Path) -> dict:
    app = tmp_path / "app"
    app.mkdir()
    (app / ".release").write_text("v1.1.0\n")
    stubs = tmp_path / "bin"
    stubs.mkdir()
    for name, extra in {
        "git": "",
        "docker": "",
        "curl": '[ -n "${HEALTH_FAILS:-}" ] && exit 22',
    }.items():
        path = stubs / name
        path.write_text(STUB.format(name=name, extra=extra))
        path.chmod(0o755)
    log = tmp_path / "calls.log"
    log.write_text("")
    env = {
        **os.environ,
        "PATH": f"{stubs}{os.pathsep}{os.environ['PATH']}",
        "STUB_LOG": str(log),
        "OPENOW_DIR": str(app),
        "HEALTH_URL": "http://127.0.0.1/api/health",
        "HEALTH_TRIES": "2",
        "HEALTH_WAIT": "0",
    }
    return {"app": app, "env": env, "log": log}


def run(
    script: str, server: dict, *args: str, **env: str
) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["sh", str(DEPLOY / script), *args],
        env={**server["env"], **env},
        capture_output=True,
        text=True,
        check=False,
    )


def calls(server: dict) -> list[str]:
    return server["log"].read_text().splitlines()


def test_deploy_builds_and_starts_the_release(server: dict) -> None:
    result = run("deploy.sh", server, "v1.2.0")

    assert result.returncode == 0, result.stderr
    log = calls(server)
    assert "git OPENOW_RELEASE= fetch --tags --force origin" in log
    assert "git OPENOW_RELEASE= checkout --force v1.2.0" in log
    assert any(
        line.startswith("docker OPENOW_RELEASE=v1.2.0 compose") and " build" in line
        for line in log
    )
    assert any(
        line.startswith("docker OPENOW_RELEASE=v1.2.0 compose")
        and " up --detach" in line
        for line in log
    )
    assert (server["app"] / ".release").read_text().strip() == "v1.2.0"
    assert (server["app"] / ".previous_release").read_text().strip() == "v1.1.0"


def test_failed_health_check_rolls_back(server: dict) -> None:
    result = run("deploy.sh", server, "v1.2.0", HEALTH_FAILS="1")

    assert result.returncode != 0
    assert "rolling back" in result.stderr.lower()
    log = calls(server)
    assert any(
        line.startswith("docker OPENOW_RELEASE=v1.1.0 compose")
        and " up --detach" in line
        for line in log
    )
    assert (server["app"] / ".release").read_text().strip() == "v1.1.0"


def test_rollback_returns_to_the_previous_image(server: dict) -> None:
    (server["app"] / ".release").write_text("v1.2.0\n")
    (server["app"] / ".previous_release").write_text("v1.1.0\n")

    result = run("rollback.sh", server)

    assert result.returncode == 0, result.stderr
    log = calls(server)
    assert "git OPENOW_RELEASE= checkout --force v1.1.0" in log
    assert not any(" build" in line for line in log), "rollback reuses the kept images"
    assert any(
        line.startswith("docker OPENOW_RELEASE=v1.1.0 compose")
        and " up --detach" in line
        for line in log
    )
    assert (server["app"] / ".release").read_text().strip() == "v1.1.0"
    assert (server["app"] / ".previous_release").read_text().strip() == "v1.2.0"


def test_rollback_needs_a_previous_release(server: dict) -> None:
    result = run("rollback.sh", server)

    assert result.returncode != 0
    assert "no previous release" in result.stderr.lower()


def test_deploy_needs_a_ref(server: dict) -> None:
    assert run("deploy.sh", server).returncode != 0
