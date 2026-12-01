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
