# OpenNow

OpenNow runs its local development stack behind one Caddy origin. The stack
contains the Next.js web app, Django API, Celery worker and beat scheduler,
PostgreSQL with PostGIS, Redis, and Caddy.

Branches, pull requests and the git rules: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Local setup

From a fresh clone to signed in as every role. You need Docker Desktop
(running) and git.

### 1. Create your `.env`

Copy the example in the repository root (next to `compose.yaml`):

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

```bash
# macOS, Linux or Git Bash
cp .env.example .env
```

Docker Compose reads `.env` automatically. It is in `.gitignore`:
**never commit it**, and keep any real keys you put in it to yourself.

### 2. Adjust it (usually nothing to change)

The example values work locally as they are: `DJANGO_DEBUG=true`,
`SMS_CONSOLE=true` (sign-in codes go to the worker log instead of being
texted), and the SMS, Turnstile and Sentry keys left empty (off).

#### Port 5432 is already in use

If `docker compose up` fails with *ports are not available* or *bind:
An attempt was made to access a socket in a way forbidden* for 5432, another
PostgreSQL on your machine (common on Windows) already holds that port. Put a
different host port in `.env`:

```bash
POSTGRES_PORT=55432
```

Only the port on your machine changes (for tools like psql or DBeaver:
`localhost:55432`); inside the stack the services still reach the database at
`db:5432`.

### 3. Start the stack

```bash
docker compose up --build --detach
```

This starts all seven services: web, api, worker, beat, db, redis and caddy.
Open <http://localhost:8080>. Caddy serves the web app and forwards `/api/*`
to Django; the health check is <http://localhost:8080/api/health> and the API
schema <http://localhost:8080/api/schema/>. After changing `.env`, run the
same command again (settings starting with `NEXT_PUBLIC_` need `--build`).

### 4. Seed the demo users

```bash
docker compose exec api python manage.py seed_demo
```

Creates a demo world in Kalibo and prints how to sign in as each role.
Running it again keeps what you changed while testing; it never runs in
production. If you closed or paused a demo shop (e.g. answered "Closed today"
at check-in), reopen the demo shops with
`docker compose exec api python manage.py seed_demo --reset`.

| Role | Who | Number | Sign in at |
|---|---|---|---|
| Customer | Juan Dela Cruz (an order is waiting at Lola's Kitchen) | +639980000001 | `/sign-in` |
| Merchant | Lola's Kitchen: approved food shop with a menu | +639980000002 | `/sign-in` |
| Merchant | Kalibo Barber: approved service business | +639980000003 | `/sign-in` |
| Merchant | Aling Nena's Sari-sari: waiting for approval | +639980000004 | `/sign-in` |
| Rider | Pedro Santos: approved, online, ₱1,000 | +639980000005 | `/sign-in` |
| Rider | Carlo Reyes: waiting for approval | +639980000006 | `/sign-in` |
| Admin | Openow Admin | +639980000009 | `/admin/login` |

### 5. Sign in

- **Customer, merchant, rider:** open `/sign-in`, enter the number, then the
  6-digit code. Codes are not texted locally; read the latest one with

  ```bash
  docker compose logs worker | grep "Your Openow code"
  ```

- **Admin:** open `/admin/login`, enter the number and the password
  `Openow-demo-2026!` (or your `DEMO_ADMIN_PASSWORD`). The first sign-in shows
  a setup key: add it to an authenticator app (Google Authenticator,
  Microsoft Authenticator, Aegis…) and type the code. Lost the app?
  `docker compose exec api python manage.py reset_admin_mfa +639980000009`.
- **Skip the codes:** `seed_demo --sessions` also prints a sign-in cookie per
  role; set it as the `sessionid` cookie for `localhost` in the browser.

### 6. Clean up and reset

- End-to-end and load runs clean up after themselves (Playwright's global
  teardown and `load/run.sh` run `e2e_cleanup`), and customer lists never show
  their test shops (owned by `+63999…` numbers) unless `E2E_SHOW_TEST_SHOPS=true`.
- Remove what end-to-end and load runs leave behind by hand (test numbers
  `+63999…`; the demo numbers `+63998…` are kept):
  `docker compose exec api python manage.py e2e_cleanup` (add `--dry-run` to
  only count).
- Start over with an empty database: `docker compose down --volumes`, then
  steps 3 and 4 again.

## Run backend checks

Start the database first, then run the checks from the repository root:

```bash
docker compose up -d db redis
uv run --project backend ruff check backend
uv run --project backend pytest --cov=backend/core --cov-branch --cov-fail-under=80
uv run --project backend pytest backend/pricing/tests --cov=backend/pricing --cov-branch --cov-fail-under=80
```

## Update the API contract

`backend/openapi.yaml` is generated from the API and never edited by hand. After
changing an endpoint, regenerate it and the web client:

```bash
uv run --project backend python backend/manage.py spectacular --file backend/openapi.yaml
pnpm --dir web run generate:api
```

`core/tests/test_schema.py` fails while the committed contract is out of date.

## Run web checks

```bash
cd web
pnpm install --frozen-lockfile
pnpm run generate:api
pnpm run lint
pnpm run typecheck
pnpm exec vitest run --coverage
pnpm run build
```
