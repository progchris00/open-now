"""Database backups to Cloudflare R2 and a weekly restore check (S4-01.1).

    python3 openow_backup.py backup          # one encrypted backup now
    python3 openow_backup.py restore-check   # restore the newest, compare
    python3 openow_backup.py loop            # backup every 6 h, check weekly

backup: pg_dump in PostgreSQL's custom format, encrypted with openssl
(AES-256-CBC, PBKDF2, 200,000 rounds) and BACKUP_PASSPHRASE, uploaded to
BACKUP_REMOTE with a manifest of every table's row count. No plain dump is
left on disk.

restore-check: the newest backup is fetched, decrypted and restored into a
scratch database (openow_restore_check), whose row counts must equal the
manifest; the scratch database is dropped afterwards.

Any failure posts to ALERT_WEBHOOK_URL (Slack/Discord-style JSON, or an
Uptime Kuma push URL) and exits 1.

Settings (environment):
    BACKUP_PASSPHRASE     required; keep a copy off the server
    BACKUP_REMOTE         an rclone remote and bucket (r2:openow-backups),
                          or an absolute local folder
    BACKUP_WORKDIR        scratch folder (default /tmp/openow-backup)
    BACKUP_EVERY_HOURS    loop: hours between backups (default 6)
    RESTORE_CHECK_DAYS    loop: days between restore checks (default 7)
    ALERT_WEBHOOK_URL     optional
    PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE   the database
    RCLONE_CONFIG_R2_*    the R2 remote (see infra/backup/README.md)

Standard library only.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from urllib.request import Request, urlopen

SCRATCH_DATABASE = "openow_restore_check"
PREFIX = "openow-"

Runner = Callable[..., subprocess.CompletedProcess]


class BackupError(Exception):
    pass


def run_command(
    command: list[str], *, env: dict | None = None
) -> subprocess.CompletedProcess:
    return subprocess.run(
        command,
        check=True,
        capture_output=True,
        text=True,
        env={**os.environ, **(env or {})},
    )


# --- encryption -----------------------------------------------------------------


def _openssl(source: Path, target: Path, passphrase: str, *, decrypt: bool) -> None:
    command = ["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-salt"]
    if decrypt:
        command.append("-d")
    command += [
        "-in",
        str(source),
        "-out",
        str(target),
        "-pass",
        "env:OPENOW_PASSPHRASE",
    ]
    subprocess.run(
        command,
        check=True,
        capture_output=True,
        env={**os.environ, "OPENOW_PASSPHRASE": passphrase},
    )


def encrypt(source: Path, target: Path, passphrase: str) -> None:
    _openssl(source, target, passphrase, decrypt=False)


# Every pg_dump --format=custom file starts with these bytes.
DUMP_MAGIC = b"PGDMP"


def decrypt(source: Path, target: Path, passphrase: str) -> None:
    """Decrypt a backup. AES-CBC alone lets about 1 wrong passphrase in 256
    through (the padding happens to look right), so the result must also
    start like a PostgreSQL dump; otherwise it is refused like a bad
    passphrase."""
    try:
        _openssl(source, target, passphrase, decrypt=True)
        with target.open("rb") as handle:
            if handle.read(len(DUMP_MAGIC)) != DUMP_MAGIC:
                raise subprocess.CalledProcessError(
                    1, "openssl", stderr=b"bad decrypt: not a PostgreSQL dump"
                )
    except subprocess.CalledProcessError:
        target.unlink(missing_ok=True)
        raise


# --- row counts -------------------------------------------------------------------


def count_rows(env: dict, database: str, run: Runner = run_command) -> dict[str, int]:
    """Exact row counts of every table in the public schema."""
    psql = ["psql", "--no-psqlrc", "-At", "--dbname", database, "-c"]
    tables = run(
        [
            *psql,
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1",
        ],
        env=env,
    ).stdout.split()
    if not tables:
        return {}
    query = " UNION ALL ".join(
        f"SELECT '{table}', count(*) FROM public.\"{table}\"" for table in tables
    )
    rows = run([*psql, query, "-F", "|"], env=env).stdout.splitlines()
    return {name: int(count) for name, count in (row.split("|") for row in rows if row)}


def compare_counts(manifest: dict[str, int], restored: dict[str, int]) -> None:
    problems = []
    for table, expected in sorted(manifest.items()):
        if table not in restored:
            problems.append(f"{table}: {expected} backed up, missing")
        elif restored[table] != expected:
            problems.append(
                f"{table}: {expected} backed up, {restored[table]} restored"
            )
    if problems:
        raise BackupError("Row counts differ after restore: " + "; ".join(problems))


# --- storage ----------------------------------------------------------------------


def _local(remote: str) -> Path | None:
    path = Path(remote)
    return path if path.is_absolute() else None


def upload(source: Path, remote: str, name: str, run: Runner) -> None:
    folder = _local(remote)
    if folder is not None:
        folder.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, folder / name)
    else:
        run(["rclone", "copyto", str(source), f"{remote}/{name}"])


def download(remote: str, name: str, target: Path, run: Runner) -> None:
    folder = _local(remote)
    if folder is not None:
        shutil.copyfile(folder / name, target)
    else:
        run(["rclone", "copyto", f"{remote}/{name}", str(target)])


def newest_backup(remote: str, run: Runner) -> str:
    folder = _local(remote)
    if folder is not None:
        names = [path.name for path in folder.glob(f"{PREFIX}*.dump.enc")]
    else:
        names = run(
            ["rclone", "lsf", remote, "--include", f"{PREFIX}*.dump.enc"]
        ).stdout.split()
    if not names:
        raise BackupError(f"No backups found in {remote}.")
    return sorted(names)[-1].removesuffix(".dump.enc")


# --- jobs -------------------------------------------------------------------------


def _settings(env: dict) -> tuple[str, str, Path]:
    passphrase = env.get("BACKUP_PASSPHRASE", "")
    remote = env.get("BACKUP_REMOTE", "")
    if not passphrase:
        raise BackupError("BACKUP_PASSPHRASE is not set.")
    if not remote:
        raise BackupError("BACKUP_REMOTE is not set.")
    workdir = Path(env.get("BACKUP_WORKDIR", "/tmp/openow-backup"))
    workdir.mkdir(parents=True, exist_ok=True)
    return passphrase, remote, workdir


def run_backup(
    env: dict,
    *,
    run: Runner = run_command,
    count_rows: Callable[[dict, str], dict[str, int]] | None = None,
    now: str | None = None,
) -> str:
    passphrase, remote, workdir = _settings(env)
    database = env.get("PGDATABASE", "opennow")
    name = PREFIX + (now or datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ"))
    counter = count_rows or (lambda env, db: globals()["count_rows"](env, db, run))

    plain = workdir / f"{name}.dump"
    secret = workdir / f"{name}.dump.enc"
    manifest = workdir / f"{name}.counts.json"
    try:
        run(
            [
                "pg_dump",
                "--format=custom",
                "--no-owner",
                "--file",
                str(plain),
                database,
            ],
            env=env,
        )
        manifest.write_text(json.dumps(counter(env, database), sort_keys=True))
        encrypt(plain, secret, passphrase)
    finally:
        plain.unlink(missing_ok=True)
    try:
        upload(secret, remote, secret.name, run)
        upload(manifest, remote, manifest.name, run)
    finally:
        secret.unlink(missing_ok=True)
        manifest.unlink(missing_ok=True)
    return name


def run_restore_check(
    env: dict,
    *,
    run: Runner = run_command,
    count_rows: Callable[[dict, str], dict[str, int]] | None = None,
) -> str:
    passphrase, remote, workdir = _settings(env)
    counter = count_rows or (lambda env, db: globals()["count_rows"](env, db, run))
    name = newest_backup(remote, run)

    secret = workdir / f"{name}.dump.enc"
    plain = workdir / f"{name}.dump"
    manifest = workdir / f"{name}.counts.json"
    try:
        download(remote, secret.name, secret, run)
        download(remote, manifest.name, manifest, run)
        decrypt(secret, plain, passphrase)
        run(["dropdb", "--if-exists", SCRATCH_DATABASE], env=env)
        run(["createdb", SCRATCH_DATABASE], env=env)
        try:
            run(
                [
                    "pg_restore",
                    "--no-owner",
                    "--exit-on-error",
                    f"--dbname={SCRATCH_DATABASE}",
                    str(plain),
                ],
                env=env,
            )
            compare_counts(
                json.loads(manifest.read_text()), counter(env, SCRATCH_DATABASE)
            )
        finally:
            run(["dropdb", "--if-exists", SCRATCH_DATABASE], env=env)
    finally:
        for path in (secret, plain, manifest):
            path.unlink(missing_ok=True)
    return name


def alert(env: dict, text: str) -> None:
    url = env.get("ALERT_WEBHOOK_URL", "")
    if not url:
        return
    body = json.dumps({"text": text, "content": text}).encode()
    try:
        urlopen(
            Request(url, data=body, headers={"Content-Type": "application/json"}),
            timeout=10,
        )
    except OSError as error:  # the failure itself is already on stderr
        print(f"Could not send the alert: {error}", file=sys.stderr)


def _describe(error: Exception) -> str:
    if isinstance(error, subprocess.CalledProcessError):
        detail = (error.stderr or "").strip() if isinstance(error.stderr, str) else ""
        return f"{' '.join(map(str, error.cmd))} failed: {detail or error}"
    return str(error)


def main(
    argv: list[str],
    *,
    env: dict | None = None,
    run: Runner = run_command,
    count_rows: Callable[[dict, str], dict[str, int]] | None = None,
) -> int:
    env = dict(os.environ if env is None else env)
    command = argv[0] if argv else "backup"
    jobs = {
        "backup": lambda: run_backup(env, run=run, count_rows=count_rows),
        "restore-check": lambda: run_restore_check(env, run=run, count_rows=count_rows),
    }
    if command == "loop":
        return _loop(env, jobs)
    if command not in jobs:
        print(
            f"Unknown command {command!r}: backup, restore-check or loop.",
            file=sys.stderr,
        )
        return 2
    try:
        name = jobs[command]()
    except Exception as error:  # noqa: BLE001 - every failure must alert
        message = f"Openow {command} failed: {_describe(error)}"
        print(message, file=sys.stderr)
        alert(env, message)
        return 1
    print(f"Openow {command} done: {name}")
    return 0


def _loop(env: dict, jobs: dict) -> int:  # pragma: no cover - runs forever
    every = float(env.get("BACKUP_EVERY_HOURS", "6")) * 3600
    check_every = float(env.get("RESTORE_CHECK_DAYS", "7")) * 86400
    last_check = time.monotonic()
    while True:
        main(["backup"], env=env)
        if time.monotonic() - last_check >= check_every:
            main(["restore-check"], env=env)
            last_check = time.monotonic()
        time.sleep(every)


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main(sys.argv[1:]))
