# OpenNow

OpenNow runs its local development stack behind one Caddy origin. The stack
contains the Next.js web app, Django API, Celery worker and beat scheduler,
PostgreSQL with PostGIS, Redis, and Caddy.

Branches, pull requests and the git rules: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Start the stack

From a fresh clone, start all seven services:

```bash
docker compose up --build
```

Open <http://localhost:8080>. Caddy serves the web app and forwards `/api/*`
to Django. The public health endpoint is available at
<http://localhost:8080/api/health>, and the generated schema is available at
<http://localhost:8080/api/schema/>.

Copy `.env.example` to `.env` to override the local defaults.

### Port 5432 is already in use

If `docker compose up` fails with *ports are not available* or *bind:
An attempt was made to access a socket in a way forbidden* for 5432, another
PostgreSQL on your machine (common on Windows) already holds that port. Put a
different host port in `.env`:

```bash
POSTGRES_PORT=55432
```

or start with `POSTGRES_PORT=55432 docker compose up --build`. Only the port
on your machine changes (for tools like psql or DBeaver: `localhost:55432`);
inside the stack the services still reach the database at `db:5432`.

## Demo data: every role, ready to sign in

```bash
docker compose exec api python manage.py seed_demo
```

Creates a customer (with an order waiting), an approved food shop with a
menu, a service business, a shop and a rider waiting for approval, an online
rider with ₱1,000 and an admin, all in Kalibo, and prints each one's number
and how to sign in. Phone codes are not texted locally; read them with
`docker compose logs worker | grep "Your Openow code"`. The admin signs in at
`/admin/login` with the printed password, then sets up an authenticator app.
Add `--sessions` to print ready sign-in cookies (`sessionid`) per role.
Running it again changes nothing; it never runs in production.

To remove what end-to-end and load runs leave behind (test numbers
`+63999…`; demo numbers `+63998…` are kept):
`docker compose exec api python manage.py e2e_cleanup`.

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
