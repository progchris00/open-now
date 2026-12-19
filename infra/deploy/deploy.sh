#!/bin/sh
# Deploy a release on the server (S1-03.2).
#
#   OPENOW_DIR=/opt/openow/production infra/deploy/deploy.sh v1.2.0
#
# Checks out <ref> (a tag, branch or commit), builds the images tagged
# with it (openow-api:<ref>, openow-web:<ref>, ...), starts them and waits
# for HEALTH_URL. The release goes to .release and the one before to
# .previous_release; that release's images stay on the server for
# rollback.sh. If the new release is not healthy, it rolls back by itself
# and exits 1.
#
# OPENOW_DIR is a clone of the repository with its .env (the production
# settings). The deploy workflow runs this over SSH.
set -eu

REF=${1:?Usage: deploy.sh <tag|branch|commit>}
OPENOW_DIR=${OPENOW_DIR:-$(pwd)}
HEALTH_URL=${HEALTH_URL:-http://127.0.0.1/api/health}
HEALTH_TRIES=${HEALTH_TRIES:-30}
HEALTH_WAIT=${HEALTH_WAIT:-5}

cd "$OPENOW_DIR"
compose() { docker compose -f compose.yaml -f compose.prod.yaml "$@"; }

healthy() {
  tries=0
  while [ "$tries" -lt "$HEALTH_TRIES" ]; do
    if curl --fail --silent --show-error --max-time 5 "$HEALTH_URL" >/dev/null; then
      return 0
    fi
    tries=$((tries + 1))
    sleep "$HEALTH_WAIT"
  done
  return 1
}

PREVIOUS=$(cat .release 2>/dev/null || true)

git fetch --tags --force origin
git checkout --force "$REF"

export OPENOW_RELEASE="$REF"
compose build
compose up --detach --remove-orphans

if healthy; then
  if [ -n "$PREVIOUS" ] && [ "$PREVIOUS" != "$REF" ]; then
    printf '%s\n' "$PREVIOUS" > .previous_release
  fi
  printf '%s\n' "$REF" > .release
  echo "Deployed $REF."
  exit 0
fi

echo "Release $REF is not healthy at $HEALTH_URL; rolling back to ${PREVIOUS:-nothing}." >&2
if [ -n "$PREVIOUS" ]; then
  git checkout --force "$PREVIOUS"
  OPENOW_RELEASE="$PREVIOUS" compose up --detach --remove-orphans
fi
exit 1
