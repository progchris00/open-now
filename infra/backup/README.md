# Database backups (S4-01.1)

`openow_backup.py` runs in its own container (`Dockerfile`: PostgreSQL 18
client tools, openssl and rclone; Python standard library only).

| Job | What it does |
|---|---|
| `backup` | `pg_dump` (custom format), encrypted with AES-256 (openssl, PBKDF2, 200,000 rounds) and `BACKUP_PASSPHRASE`, uploaded with a row-count manifest. No plain dump stays on disk. |
| `restore-check` | Fetches the newest backup, decrypts it, restores it into a scratch database (`openow_restore_check`) and compares every table's row count with the manifest, then drops the scratch database. |
| `loop` | `backup` every `BACKUP_EVERY_HOURS` (6) and `restore-check` every `RESTORE_CHECK_DAYS` (7). This is what the `backup` service in `compose.prod.yaml` runs. |

Any failure posts `{"text": ..., "content": ...}` to `ALERT_WEBHOOK_URL`
(Slack, Discord, or an Uptime Kuma push monitor) and exits 1.

## Setting it up (Backlog: needs the Cloudflare account)

1. In Cloudflare R2 (free tier), create the bucket `openow-backups` and an
   API token with Object Read & Write on it.
2. On the server, set in the environment used by
   `docker compose -f compose.yaml -f compose.prod.yaml`:

   ```sh
   BACKUP_PASSPHRASE=...          # long and random; keep a copy off the server
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
   ALERT_WEBHOOK_URL=...          # optional
   ```

3. Add an R2 lifecycle rule to delete objects after 30 days.

## By hand

```sh
docker compose -f compose.yaml -f compose.prod.yaml run --rm backup backup
docker compose -f compose.yaml -f compose.prod.yaml run --rm backup restore-check
```

To restore for real, fetch a `*.dump.enc`, then:

```sh
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in FILE.dump.enc -out FILE.dump
pg_restore --no-owner --clean --dbname=opennow FILE.dump
```

## Tests

`infra/tests/test_backup_script.py` (CI: 80% coverage) checks the
encryption, the row-count comparison, the backup and restore flows (with a
stand-in database), the rclone route to R2 and the failure alert.
