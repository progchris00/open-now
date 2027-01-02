"""Backups every 6 hours to R2 and a weekly restore check (S4-01.1).

infra/backup/openow_backup.py:
- backup: pg_dump (custom format), encrypted with openssl AES-256 (PBKDF2)
  and BACKUP_PASSPHRASE, uploaded with a row-count manifest to
  BACKUP_REMOTE (an rclone remote such as r2:openow-backups, or a local
  folder);
- restore-check: the newest backup is decrypted, restored into a scratch
  database and its row counts compared with the manifest;
- any failure posts an alert to ALERT_WEBHOOK_URL and exits non-zero.
"""

from __future__ import annotations

import io
import json
import shutil
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backup"))

import openow_backup as backup  # noqa: E402

PASSPHRASE = "correct horse battery staple"
DUMP = b"PGDMP\x01\x0e\x00" + b"orders and cash records " * 200

pytestmark = pytest.mark.skipif(shutil.which("openssl") is None, reason="needs openssl")


def test_backup_file_is_encrypted(tmp_path: Path) -> None:
    plain = tmp_path / "db.dump"
    plain.write_bytes(DUMP)
    secret = tmp_path / "db.dump.enc"

    backup.encrypt(plain, secret, PASSPHRASE)

    data = secret.read_bytes()
    assert data.startswith(b"Salted__")
    assert b"PGDMP" not in data and b"cash records" not in data

    restored = tmp_path / "back.dump"
    backup.decrypt(secret, restored, PASSPHRASE)
    assert restored.read_bytes() == DUMP

    with pytest.raises(subprocess.CalledProcessError):
        backup.decrypt(secret, tmp_path / "wrong.dump", "not the passphrase")


def test_restore_row_counts_match() -> None:
    manifest = {"orders_order": 12, "cash_cashrecord": 40}

    backup.compare_counts(manifest, {"orders_order": 12, "cash_cashrecord": 40})

    with pytest.raises(
        backup.BackupError, match="cash_cashrecord: 40 backed up, 39 restored"
    ):
        backup.compare_counts(manifest, {"orders_order": 12, "cash_cashrecord": 39})
    with pytest.raises(backup.BackupError, match="orders_order: 12 backed up, missing"):
        backup.compare_counts(manifest, {"cash_cashrecord": 40})


class FakeDatabase:
    """Stands in for pg_dump, pg_restore and psql."""

    def __init__(self) -> None:
        self.counts = {"orders_order": 3, "cash_cashrecord": 7}
        self.calls: list[list[str]] = []

    def __call__(self, command: list[str], **kwargs):
        self.calls.append(command)
        if command[0] == "pg_dump":
            Path(command[command.index("--file") + 1]).write_bytes(DUMP)
        return subprocess.CompletedProcess(command, 0, "", "")


def settings(tmp_path: Path, **extra: str) -> dict:
    return {
        "BACKUP_PASSPHRASE": PASSPHRASE,
        "BACKUP_REMOTE": str(tmp_path / "remote"),
        "BACKUP_WORKDIR": str(tmp_path / "work"),
        "PGHOST": "db",
        "PGUSER": "opennow",
        "PGDATABASE": "opennow",
        **extra,
    }


def test_backup_uploads_an_encrypted_dump_and_its_counts(tmp_path: Path) -> None:
    database = FakeDatabase()

    name = backup.run_backup(
        settings(tmp_path), run=database, count_rows=lambda env, db: database.counts
    )

    remote = tmp_path / "remote"
    assert (remote / f"{name}.dump.enc").read_bytes().startswith(b"Salted__")
    manifest = json.loads((remote / f"{name}.counts.json").read_text())
    assert manifest == {"orders_order": 3, "cash_cashrecord": 7}
    assert database.calls[0][:3] == ["pg_dump", "--format=custom", "--no-owner"]
    assert not list((tmp_path / "work").glob("*.dump")), "no plain dump left behind"


def test_restore_check_restores_the_newest_backup(tmp_path: Path) -> None:
    database = FakeDatabase()
    env = settings(tmp_path)
    backup.run_backup(env, run=database, count_rows=lambda env, db: database.counts)
    newest = backup.run_backup(
        env,
        run=database,
        count_rows=lambda env, db: database.counts,
        now="29991231T000000Z",
    )
    restored_into: list[str] = []

    checked = backup.run_restore_check(
        env,
        run=database,
        count_rows=lambda env, db: restored_into.append(db) or database.counts,
    )

    assert checked == newest
    assert restored_into == ["openow_restore_check"]
    restore = next(c for c in database.calls if c[0] == "pg_restore")
    assert "--dbname=openow_restore_check" in restore
    assert ["dropdb", "--if-exists", "openow_restore_check"] in [
        c[:3] for c in database.calls
    ]


def test_a_failure_sends_an_alert_and_exits(tmp_path: Path) -> None:
    def broken(command, **kwargs):
        raise subprocess.CalledProcessError(1, command, stderr="connection refused")

    env = settings(tmp_path, ALERT_WEBHOOK_URL="https://alerts.example/hook")
    with patch.object(backup, "urlopen", return_value=io.BytesIO(b"ok")) as post:
        code = backup.main(["backup"], env=env, run=broken)

    assert code == 1
    sent = json.loads(post.call_args.args[0].data)
    assert "backup failed" in sent["text"].lower()
    assert "connection refused" in sent["text"]


def test_a_missing_passphrase_is_refused(tmp_path: Path) -> None:
    env = settings(tmp_path)
    del env["BACKUP_PASSPHRASE"]

    assert backup.main(["backup"], env=env, run=FakeDatabase()) == 1


def test_count_rows_reads_every_public_table() -> None:
    def psql(command, **kwargs):
        query = command[-1] if command[-2] != "-F" else command[-3]
        if query.startswith("SELECT tablename"):
            out = "accounts_account\norders_order\n"
        else:
            assert '"orders_order"' in query and "UNION ALL" in query
            out = "accounts_account|4\norders_order|9\n"
        return subprocess.CompletedProcess(command, 0, out, "")

    assert backup.count_rows({}, "opennow", run=psql) == {
        "accounts_account": 4,
        "orders_order": 9,
    }


def test_r2_goes_through_rclone(tmp_path: Path) -> None:
    calls: list[list[str]] = []

    def fake(command, **kwargs):
        calls.append(command)
        if command[0] == "pg_dump":
            Path(command[command.index("--file") + 1]).write_bytes(DUMP)
        if command[:2] == ["rclone", "lsf"]:
            return subprocess.CompletedProcess(
                command, 0, "openow-20261201T000000Z.dump.enc\n", ""
            )
        return subprocess.CompletedProcess(command, 0, "", "")

    env = settings(tmp_path, BACKUP_REMOTE="r2:openow-backups")
    name = backup.run_backup(
        env, run=fake, count_rows=lambda env, db: {}, now="20261201T000000Z"
    )

    uploads = [c for c in calls if c[:2] == ["rclone", "copyto"]]
    assert [c[-1] for c in uploads] == [
        f"r2:openow-backups/{name}.dump.enc",
        f"r2:openow-backups/{name}.counts.json",
    ]
    assert backup.newest_backup("r2:openow-backups", fake) == name


def test_unknown_command() -> None:
    assert backup.main(["dance"], env={}) == 2


def test_a_wrong_passphrase_is_always_refused(tmp_path: Path) -> None:
    """Z1: AES-CBC alone accepts about 1 wrong passphrase in 256 (the padding
    happens to look right), which made the check above flaky. decrypt must
    refuse every wrong passphrase, not just most."""
    plain = tmp_path / "db.dump"
    plain.write_bytes(DUMP)
    secret = tmp_path / "db.dump.enc"
    backup.encrypt(plain, secret, PASSPHRASE)

    for n in range(300):
        with pytest.raises(subprocess.CalledProcessError):
            backup.decrypt(secret, tmp_path / f"wrong-{n}.dump", f"not the passphrase {n}")
        assert not (tmp_path / f"wrong-{n}.dump").exists()
