#!/usr/bin/env bash
# Puts a version of Patria Learn online on this machine. Needs only bash and Docker.
#
#   deploy/server/release.sh 0.2.0   back up, migrate, confirm, switch, open the pages. Goes back if a page fails
#   deploy/server/release.sh back    start the previous version again
#
# The database is never taken back, so nothing people wrote is lost.
# Each version keeps the compose.yml and nginx.conf it was released with, so going back brings those back too.
# When SITE_ADDRESS starts with https:// this is a server: then nginx also gets compose.server.yml,
# nginx.server.conf and Cloudflare's certificate, and the certificate in certificates/ is checked first.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
umask 077

project=${PATRIA_PROJECT:-patria-learn}
settings_name=${PATRIA_SETTINGS:-server.env}
settings=$PWD/$settings_name
state=state/$project
backups=backups/$project

say() { printf '%s\n' "$*"; }
step() { printf '\n%s\n' "$*"; }
stop() { printf '\nStopped. %s\n' "$*" >&2; exit 1; }

# The folder with the setup files of a version: the new ones for the version being released, the kept ones for any other.
setup_of() {
  if [[ $1 == "$wanted" ]]; then printf '%s' "$state/setups/$new_setup"; else printf '%s' "$state/setups/$(saved "versions/$1")"; fi
}
# compose <version> <arguments>: every Docker command goes through here.
compose() {
  local version=$1 setup
  shift
  setup=$(setup_of "$version")
  local files=(--file "$setup/compose.yml")
  [[ ! -f $setup/compose.server.yml ]] || files+=(--file "$setup/compose.server.yml")
  APP_VERSION=$version SETTINGS_FILE=$settings docker compose --progress quiet --project-name "$project" --env-file "$settings" "${files[@]}" "$@"
}
ops() { compose "$1" run --rm --no-deps --pull never -T ops "${@:2}"; }
saved() { if [[ -f $state/$1 ]]; then cat "$state/$1"; fi; }
save() { printf '%s' "$2" >"$state/$1.new" && mv "$state/$1.new" "$state/$1"; }
has_image() { docker image inspect "patria-learn:$1" >/dev/null 2>&1; }

start_data() { compose "$1" up --detach --no-build --wait --wait-timeout 90 "${@:2}" db storage; }
start() {
  compose "$1" up --detach --no-deps --no-build --pull never --wait --wait-timeout 90 app nginx || return 1
  # A new certificate is a new file under the same name, so Docker sees nothing to replace. A new container
  # may not take the signal yet, and has read the new file anyway.
  [[ ! -f $(setup_of "$1")/compose.server.yml ]] || compose "$1" exec -T nginx nginx -s reload >/dev/null 2>&1 || true
}
# A value from the settings file, without quotes or a Windows line end.
setting() {
  local line
  line=$(grep -E "^$1=" "$settings" | tail -n 1 || true)
  line=${line#*=}
  line=${line%$'\r'}
  line=${line#\"}
  line=${line%\"}
  line=${line#\'}
  printf '%s' "${line%"'"}"
}
# Stops when the certificate in certificates/ wouldn't work for this name. $1: the name.
check_certificate() {
  local file=certificates/site.pem key=certificates/site.key end
  [[ -f $file && -f $key ]] || stop "deploy/$file and deploy/$key have to be there, from Cloudflare: see docs/going-online.md. Nothing was changed."
  openssl x509 -in "$file" -noout 2>/dev/null || stop "deploy/$file isn't a certificate. Nothing was changed."
  openssl x509 -in "$file" -noout -checkend 0 >/dev/null || stop "The certificate in deploy/$file has run out. Make a new one at Cloudflare. Nothing was changed."
  [[ $(openssl x509 -in "$file" -noout -checkhost "$1") == *"does match"* ]] || stop "The certificate in deploy/$file isn't for $1. Nothing was changed."
  [[ $(openssl x509 -in "$file" -noout -pubkey) == "$(openssl pkey -in "$key" -pubout 2>/dev/null)" ]] || stop "deploy/$key doesn't belong to deploy/$file. Nothing was changed."
  end=$(openssl x509 -in server/cloudflare-origin-pull.pem -noout -enddate)
  end=${end% GMT}
  if (($(date -u +%Y) >= ${end##* })); then
    say "Warning: Cloudflare's certificate in deploy/server/cloudflare-origin-pull.pem ends on ${end#notAfter=}. Get the new one from Cloudflare before that day, or every visit is refused."
  fi
}
# Keeps a server's disk from filling up with old images of the site. The version that is online and the one
# before it always stay, and only images that were released here are removed. Old dumps are nightly.sh's.
tidy() {
  local file version keep
  keep=$(saved previous)
  for file in "$state"/images/*; do
    version=${file##*/}
    [[ -f $file && $version != "$wanted" && $version != "$keep" ]] || continue
    if ! has_image "$version" || docker rmi "patria-learn:$version" >/dev/null 2>&1; then rm -f "$file"; fi
  done
}
works() { ops "$1" smoke http://nginx; }

# Says what visitors get now, by opening the pages, not by assuming.
report_current() {
  local version
  if [[ -z $current$switching ]]; then
    say "No version is known to be online."
    return
  fi
  # After a release that was cut off, either of the two can be the one that answers.
  for version in $switching $current; do
    if works "$version" 2>/dev/null; then
      say "Version $version is still online."
      return
    fi
  done
  say "Version ${current:-$switching} should still be online, but its pages don't work. Look at: docker logs $project-app-1, and docker logs $project-nginx-1"
}
stop_before_switch() {
  step "$1"
  report_current >&2
  stop "$2"
}

# Starts a version that was online before. $1: the version.
go_back_to() {
  step "Going back to $1"
  if start_data "$1" && start "$1" && works "$1"; then
    save current "$1"
    rm -f "$state/switching"
    [[ $1 != "$previous" ]] || rm -f "$state/previous"
    return 0
  fi
  # Going back by hand leaves a version that may still work. After a cut-off switch that is the newer one.
  local other=${switching:-$current}
  if [[ $wanted == back && $1 != "$other" ]] && start_data "$other" && start "$other" && works "$other"; then
    stop "Version $1 doesn't work, so version $other stays online."
  fi
  stop "Version $1 doesn't work either, so the site is down. Look at: docker logs $project-app-1, and docker logs $project-nginx-1"
}

[[ $# -eq 1 ]] || stop "Say which version: deploy/server/release.sh 0.2.0, or: deploy/server/release.sh back"
wanted=$1
[[ $wanted == back || $wanted =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "\"$wanted\" isn't a version. Write it like 0.2.0"
[[ -f $settings ]] || stop "deploy/$settings_name is missing. Copy deploy/settings.example.env to it and fill it in."

site=$(setting SITE_ADDRESS)
host=
[[ $site != https://* ]] || host=${site#https://}
setup_files=(compose.yml nginx.conf)
# Where the owner changes a setting. On a server, a release writes server.env anew.
where=deploy/$settings_name
if [[ -n $host ]]; then
  setup_files+=(server/compose.server.yml server/nginx.server.conf server/cloudflare-origin-pull.pem)
  where="deploy/online.env on your PC (it arrives here as $settings_name)"
fi

mkdir -p "$state" "$backups"
# restore.sh holds this lock itself and calls us with LOCK_HELD=yes, so nothing gets in between the two.
if [[ ${LOCK_HELD:-} != yes ]]; then
  exec 9>"$state/lock"
  flock --nonblock 9 || stop "Another release or a backup is running on this machine. Nothing was changed. Try again when it is done."
fi

current=$(saved current)
previous=$(saved previous)
# Left behind when a release was cut off in the middle of a switch. Then `current` is still the last one that worked.
switching=$(saved switching)

if [[ $wanted == back ]]; then
  if [[ -n $switching ]]; then target=$current; else target=$previous; fi
  [[ -n $target ]] || stop "No earlier version is known on this machine, so there is nothing to go back to. Nothing was changed."
  has_image "$target" || stop "The image of version $target isn't on this machine any more. Release a working version instead. Nothing was changed."
  go_back_to "$target"
  step "Version $target is online again. The database stayed as it is."
  exit 0
fi

step "1. Check"
has_image "$wanted" || stop "There is no image of version $wanted on this machine. Nothing was changed."
# The version to go back to when this one doesn't work.
earlier=$current
[[ $current != "$wanted" ]] || earlier=$previous
[[ -z $earlier ]] || has_image "$earlier" || stop "The image of version $earlier is gone, so there would be no way back. Nothing was changed."
if [[ -n $host ]]; then
  for file in "${setup_files[@]}"; do [[ -f $file ]] || stop "deploy/$file is missing. Nothing was changed."; done
  check_certificate "$host"
  mkdir -p "$state/images" && : >"$state/images/$wanted"
fi
# Equal setup files share one folder, so Docker only replaces what changed.
new_setup=$(cat "${setup_files[@]}" | sha256sum | cut -c1-12)
# Otherwise the files that work with the online version would be lost, and with them the way back.
[[ $current != "$wanted" || $new_setup == "$(saved "versions/$wanted")" ]] || stop "compose.yml or nginx.conf${host:+, or one of the files only a server has,} changed since version $wanted went online. Release the change under a new number. Nothing was changed."
mkdir -p "$state/setups/$new_setup" "$state/versions"
cp "${setup_files[@]}" "$state/setups/$new_setup/"
compose "$wanted" config --quiet || stop "Docker can't read deploy/compose.yml with the settings in deploy/$settings_name. Nothing was changed."
ops "$wanted" settings || stop "Fix these in $where. Nothing was changed."
# Through the image's start script, or a file it fills in would never be checked.
compose "$wanted" run --rm --no-deps -T -e NGINX_ENTRYPOINT_QUIET_LOGS=1 nginx nginx -t -q || stop "The check of deploy/nginx.conf${host:+ and deploy/server/nginx.server.conf} failed. The reason is above. Nothing was changed."

step "2. Back up"
# Only starts what isn't running. Changes to the database container wait until the backup is made.
running=${current:-$wanted}
# One that doesn't start is made again from its file, or a mistake that was fixed there would never go away.
start_data "$running" --no-recreate || start_data "$running" || stop_before_switch "The database or the image storage doesn't start." "Look at: docker logs $project-db-1, and docker logs $project-storage-1"
backup=$backups/$(date -u +%Y%m%d-%H%M%S)-before-$wanted.dump
errors=$state/backup-errors
if ! compose "$running" run --rm --no-deps -T backup sh -c 'pg_dump --format=custom "$DATABASE_URL"' >"$backup.part" 2>"$errors" ||
  ! compose "$running" run --rm --no-deps -T backup pg_restore --file=/dev/null <"$backup.part" 2>"$errors"; then
  cat "$errors" >&2
  rm -f "$backup.part"
  hint=
  # Postgres sets itself up on its first start. When that fails halfway, a later start doesn't finish it, and it lets nobody in.
  # Only this error shows that. Any other one can come from a database that holds something.
  if grep -q 'server at "db".*no pg_hba.conf entry' "$errors"; then
    hint=" Its very first start went wrong, so it is only half made. When you are sure that it holds nothing, remove it and release again: docker rm --force $project-db-1 && docker volume rm ${project}_db"
  fi
  stop_before_switch "The backup failed." "No backup, no release. The database wasn't changed.$hint"
fi
mv "$backup.part" "$backup"
say "deploy/$backup ($(du -h "$backup" | cut -f1)), and all of it can be read back."
if ! start_data "$wanted"; then
  compose "$wanted" logs --no-log-prefix --tail 10 db storage >&2 || true
  [[ -z $current ]] || start_data "$running" || true
  stop_before_switch "The database or the image storage doesn't start with this version's compose.yml." "Fix deploy/compose.yml and release again."
fi

step "3. Migrate"
ops "$wanted" migrate || stop_before_switch "The migration failed." "Fix the migration and release again."
ops "$wanted" storage || stop_before_switch "The image storage isn't ready." "The migrations stay in the database. They only add, so nothing is broken by them."

step "4. Confirm"
ops "$wanted" confirm || stop_before_switch "A migration is missing from the database." "Migrations that did run stay. They only add, so nothing is broken by them."

step "5. Switch to $wanted"
save switching "$wanted"
save "versions/$wanted" "$new_setup"
trap 'say "Cut off in the middle of a switch. Run the release again, or go back with: deploy/server/release.sh back" >&2' EXIT
if start "$wanted" && works "$wanted"; then
  if [[ $current != "$wanted" ]]; then save previous "$current"; fi
  save current "$wanted"
  rm -f "$state/switching"
  trap - EXIT
  # The release is done. A failure here must not say otherwise.
  [[ -z $host ]] || tidy || say "Old images couldn't all be removed."
  step "Version $wanted is online."
  exit 0
fi

trap - EXIT
step "6. Version $wanted doesn't work"
compose "$wanted" logs --no-log-prefix --tail 20 app >&2 || true
# These already ran, so an edited one would never run again.
keeps="The database keeps its changes, so don't edit this version's migrations: write a new one."
if [[ -z $earlier ]]; then
  compose "$wanted" stop app
  rm -f "$state/switching" "$state/current"
  stop "There is no earlier version to go back to, so nothing is online. $keeps"
fi
go_back_to "$earlier"
stop "Version $wanted didn't work, so version $earlier is online again. Nothing people wrote is lost. $keeps"
