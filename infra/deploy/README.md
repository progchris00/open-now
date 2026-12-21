# Deploy and rollback (S1-03.2)

| When | What happens |
|---|---|
| A pull request is merged into `develop` | `.github/workflows/deploy.yml` deploys `develop` to **staging** |
| `develop` is merged into `main` and tagged `v1.x.x` | The tag is deployed to **production** |
| Actions → Deploy → Run workflow, action **rollback** | The chosen environment goes back to its previous release |

Each deploy runs `infra/deploy/deploy.sh <ref>` on the server over SSH:

1. It checks out the ref.
2. It builds the images tagged with it (`openow-api:<ref>`, `openow-web:<ref>`, ...).
3. It starts them and waits for `/api/health`.

The previous release's images stay on the server, recorded in `.previous_release`. If the new release isn't healthy, the script rolls back by itself. After the deploy, the workflow runs the Playwright smoke test (`e2e/smoke.spec.ts`) against the site.

`infra/deploy/rollback.sh` starts the previous release's images again (nothing is rebuilt) and swaps the two records, so running it twice returns to where you were.

## Server setup (Backlog: S1-03.1)

On the Oracle server, set up one clone per environment, e.g. `/opt/openow/staging` and `/opt/openow/production`. Each needs a `.env` with the production settings (see `compose.prod.yaml`, `infra/backup/README.md` and `docker/uptime-kuma/README.md`). In GitHub:

| Where | Setting |
|---|---|
| Repository variable | `DEPLOY_ENABLED=true` |
| Environments `staging` and `production` | Secrets: `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, `DEPLOY_USER` |
| Environments `staging` and `production` | Variables: `DEPLOY_DIR`, `SITE_URL` |
| Environment `production` | A required reviewer |

Caddy on the server serves both sites, with Cloudflare DNS in front.
