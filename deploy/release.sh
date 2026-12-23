#!/usr/bin/env bash
# Puts a version of Patria Learn online on this machine. Needs only bash and Docker.
#
#   deploy/release.sh 0.2.0   back up, migrate, confirm, switch, open the pages. Goes back if a page fails
#   deploy/release.sh back    start the previous version again
#
# The database is never taken back, so nothing people wrote is lost.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
umask 077

project=${PATRIA_PROJECT:-patria-learn}
settings=${PATRIA_SETTINGS:-server.env}
state=state/$project
backups=backups/$project

say() { printf '%s\n' "$*"; }
step() { printf '\n%s\n' "$*"; }
stop() { printf '\nStopped. %s\n' "$*" >&2; exit 1; }

# compose <version> <arguments>: every Docker command goes through here.
compose() {
  local version=$1
  shift
  APP_VERSION=$version SETTINGS_FILE=$settings docker compose --progress quiet --project-name "$project" --env-file "$settings" --file compose.yml "$@"
}
ops() { compose "$1" run --rm --no-deps --pull never -T ops "${@:2}"; }
saved() { if [[ -f $state/$1 ]]; then cat "$state/$1"; fi; }
save() { printf '%s' "$2" >"$state/$1.new" && mv "$state/$1.new" "$state/$1"; }
has_image() { docker image inspect "patria-learn:$1" >/dev/null 2>&1; }

start() { compose "$1" up --detach --no-deps --no-build --pull never --wait --wait-timeout 90 app nginx; }
works() { ops "$1" smoke http://nginx; }

# Says what visitors get now, by opening the pages, not by assuming.
report_current() {
  if [[ -z $current ]]; then
    say "No version was online before, so there is still nothing to visit."
  elif works "$current"; then
    say "Version $current is still online."
  else
    say "Version $current should still be online, but its pages don't work. Look at: docker logs $project-app-1"
  fi
}
stop_before_switch() {
  step "$1"
  report_current >&2
  stop "$2"
}

# Starts a version that was online before. $1: the version.
go_back_to() {
  step "Going back to $1"
  has_image "$1" || stop "The image of version $1 isn't on this machine any more. Release a working version instead."
  if start "$1" && works "$1"; then
    save current "$1"
    rm -f "$state/switching"
    return 0
  fi
  stop "Version $1 doesn't work either, so the site is down. Look at: docker logs $project-app-1"
}

[[ $# -eq 1 ]] || stop "Say which version: deploy/release.sh 0.2.0, or: deploy/release.sh back"
wanted=$1
[[ $wanted == back || $wanted =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "\"$wanted\" isn't a version. Write it like 0.2.0"
[[ -f $settings ]] || stop "deploy/$settings is missing. Copy deploy/settings.example.env and fill it in."

mkdir -p "$state" "$backups"
exec 9>"$state/lock"
flock --nonblock 9 || stop "Another release is running on this machine. Nothing was changed."

current=$(saved current)
previous=$(saved previous)
# Left behind when a release was cut off in the middle of a switch. Then `current` is still the last one that worked.
switching=$(saved switching)

if [[ $wanted == back ]]; then
  if [[ -n $switching ]]; then target=$current; else target=$previous; fi
  [[ -n $target ]] || stop "No earlier version is known on this machine, so there is nothing to go back to. Nothing was changed."
  go_back_to "$target"
  [[ $target != "$previous" ]] || rm -f "$state/previous"
  step "Version $target is online again. The database stayed as it is."
  exit 0
fi

step "1. Check"
has_image "$wanted" || stop "There is no image of version $wanted on this machine. Nothing was changed."
[[ -z $current ]] || has_image "$current" || stop "The image of version $current is gone, so there would be no way back. Nothing was changed."
ops "$wanted" settings || stop "Fix these in deploy/$settings. Nothing was changed."
compose "$wanted" up --detach --no-build --wait --wait-timeout 90 db storage || stop "The database or the image storage doesn't start. Look at: docker logs $project-db-1"

step "2. Back up"
backup=$backups/$(date -u +%Y%m%d-%H%M%S)-before-$wanted.dump
if ! compose "$wanted" run --rm --no-deps -T backup sh -c 'pg_dump --format=custom "$DATABASE_URL"' >"$backup.part" ||
  ! compose "$wanted" run --rm --no-deps -T backup pg_restore --list <"$backup.part" >/dev/null; then
  rm -f "$backup.part"
  stop_before_switch "The backup failed." "No backup, no release. The database wasn't changed."
fi
mv "$backup.part" "$backup"
say "deploy/$backup ($(du -h "$backup" | cut -f1)), and it can be read back."

step "3. Migrate"
ops "$wanted" migrate || stop_before_switch "The migration failed." "Fix the migration and release again."
ops "$wanted" storage || stop_before_switch "The image storage isn't ready." "The migrations stay in the database. They only add, so the old version still works."

step "4. Confirm"
ops "$wanted" confirm || stop_before_switch "A migration is missing from the database." "Migrations that did run stay. They only add, so the old version still works."

step "5. Switch to $wanted"
save switching "$wanted"
trap 'say "Cut off in the middle of a switch. Run the release again, or go back with: deploy/release.sh back" >&2' EXIT
if start "$wanted" && works "$wanted"; then
  if [[ $current != "$wanted" ]]; then save previous "$current"; fi
  save current "$wanted"
  rm -f "$state/switching"
  trap - EXIT
  step "Version $wanted is online."
  exit 0
fi

trap - EXIT
step "6. Version $wanted doesn't work"
compose "$wanted" logs --no-log-prefix --tail 20 app >&2 || true
earlier=$current
[[ $current != "$wanted" ]] || earlier=$previous
if [[ -z $earlier ]]; then
  compose "$wanted" stop app
  rm -f "$state/switching"
  stop "There is no earlier version to go back to, so nothing is online. The database keeps its changes."
fi
go_back_to "$earlier"
stop "Version $wanted didn't work, so version $earlier is online again. The database keeps its changes, and nothing people wrote is lost."
