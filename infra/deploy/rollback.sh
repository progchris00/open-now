#!/bin/sh
# Go back to the previous release (S1-03.2).
#
#   OPENOW_DIR=/opt/openow/production infra/deploy/rollback.sh
#
# Starts the previous release's images again (kept on the server by
# deploy.sh, so nothing is rebuilt) and swaps .release and
# .previous_release, so running it twice returns to where you were.
set -eu

OPENOW_DIR=${OPENOW_DIR:-$(pwd)}
cd "$OPENOW_DIR"

PREVIOUS=$(cat .previous_release 2>/dev/null || true)
CURRENT=$(cat .release 2>/dev/null || true)
if [ -z "$PREVIOUS" ]; then
  echo "No previous release recorded in $OPENOW_DIR/.previous_release." >&2
  exit 1
fi

git checkout --force "$PREVIOUS"
OPENOW_RELEASE="$PREVIOUS" docker compose -f compose.yaml -f compose.prod.yaml \
  up --detach --remove-orphans

printf '%s\n' "$PREVIOUS" > .release
if [ -n "$CURRENT" ]; then
  printf '%s\n' "$CURRENT" > .previous_release
fi
echo "Rolled back to $PREVIOUS."
