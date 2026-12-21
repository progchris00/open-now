#!/bin/sh
# S4-14.1: run the lunch-rush load test.
#
#   load/run.sh                      # the local compose stack, 20 customers
#   CUSTOMERS=50 BASE_URL=https://staging.openow.online \
#     E2E_SEED_COMMAND="ssh staging 'cd openow && docker compose exec -T api python manage.py e2e_seed'" \
#     load/run.sh                    # staging
#
# Test accounts come from the guarded e2e_seed command (never real
# customers). k6 runs in its official container, so nothing is installed.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
CUSTOMERS=${CUSTOMERS:-20}
SEED=${E2E_SEED_COMMAND:-docker compose exec -T api python manage.py e2e_seed}
# Locally k6 shares the Caddy container's network, so it calls the site as
# 127.0.0.1 (an allowed host), like a browser on the server would.
NETWORK=${K6_NETWORK:-container:open-now-caddy-1}
BASE_URL=${BASE_URL:-http://127.0.0.1:80}

cd "$ROOT"
JSON=$(sh -c "$SEED --customers $CUSTOMERS" | tail -n 1)
# python3, or python where python3 is only a stub (Windows).
PYTHON=python3
"$PYTHON" -c "" 2>/dev/null || PYTHON=python
field() { printf '%s' "$JSON" | "$PYTHON" -c "import json,sys; print($1)"; }
[ -n "$(field 'json.load(sys.stdin)["shop_id"]')" ] || { echo "No seed output: $JSON" >&2; exit 1; }

docker run --rm -i --network "$NETWORK" \
  -e BASE_URL="$BASE_URL" \
  -e SHOP_ID="$(field 'json.load(sys.stdin)["shop_id"]')" \
  -e AREA_ID="$(field 'json.load(sys.stdin)["area_id"]')" \
  -e PRODUCT_IDS="$(field '",".join(map(str, json.load(sys.stdin)["product_ids"]))')" \
  -e SESSIONS="$(field '",".join(json.load(sys.stdin)["customer_sessions"])')" \
  -e PEAK_VUS="${PEAK_VUS:-$CUSTOMERS}" \
  -e P95_MS="${P95_MS:-500}" \
  grafana/k6:1.4.2 run - < "$ROOT/load/lunch-rush.test.js" || STATUS=$?

# Remove the test customers, shop and orders this run made (F2).
CLEANUP=${E2E_CLEANUP_COMMAND:-docker compose exec -T api python manage.py e2e_cleanup}
sh -c "$CLEANUP" | head -n 1 || true
exit "${STATUS:-0}"
