#!/usr/bin/env bash
# UI30-1: fail on known security issues in production packages.
# Web: high or critical (pnpm audit). Backend: any known issue (pip-audit).
set -euo pipefail
root="$(cd "$(dirname "$0")/../../.." && pwd)"
ignore="$root/.github/security-ignore.txt"
ids=$(sed -e 's/#.*//' "$ignore" | tr -s ' \t' '\n' | grep -v '^$' || true)

retry() { "$@" || { echo "Retrying once: $*"; sleep 10; "$@"; }; }

echo "== Web packages =="
pnpm_ignore=()
for id in $ids; do case "$id" in CVE-*) pnpm_ignore+=(--ignore "$id");; esac; done
(cd "$root/web" && retry pnpm audit --prod --audit-level high "${pnpm_ignore[@]}")

echo "== Backend packages =="
req="$(mktemp)"
uv export --project "$root/backend" --frozen --no-dev --no-hashes --no-emit-project > "$req"
pip_ignore=()
for id in $ids; do pip_ignore+=(--ignore-vuln "$id"); done
retry uvx pip-audit -r "$req" --no-deps --strict "${pip_ignore[@]}"
