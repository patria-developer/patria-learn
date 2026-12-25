#!/usr/bin/env bash
# Runs one of the site's own commands with the version that is online, under the same lock as a release.
#   server/ops.sh forget-member someone@example.org [--yes]
# From the PC: bun run server forget-member …
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
project=${PATRIA_PROJECT:-patria-learn}
state=state/$project
stop() { printf '\nStopped. %s\n' "$*" >&2; exit 1; }

version=$(cat "$state/current" 2>/dev/null) || stop "No version is online on this server yet."
setup=$(cat "$state/versions/$version")
exec 9>"$state/lock"
flock --wait 600 9 || stop "A release or a backup is still running. Try again later."
files=(--file "$state/setups/$setup/compose.yml")
APP_VERSION=$version SETTINGS_FILE=$PWD/server.env docker compose --progress quiet --project-name "$project" --env-file server.env "${files[@]}" run --rm --no-deps --pull never -T ops "$@"
