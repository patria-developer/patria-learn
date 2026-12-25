#!/usr/bin/env bash
# Brings a backup back. Needs this folder, an image of the site, the settings file, bash and Docker.
#
# From the PC the owner types: bun run server restore …
#
#   deploy/backup/restore.sh                    lists the backups outside
#   deploy/backup/restore.sh latest             brings the newest back on a server without data
#   deploy/backup/restore.sh 20261223           the newest of that day, or name the time: 20261223-030000
#     --replace                    also when there is data here. A dump of it is made first
#     --version 0.3.0              go online with this version, the backup's or a newer one
#     --without-missing-pictures   also when the backup lacks pictures the database knows
#
# The database is replaced in one step: it is either what it was, or all of the backup.
# The lock is held until the version is online, so no night gets in between.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source-path=SCRIPTDIR source=backup-lib.sh
. ./backup/backup-lib.sh

wanted=
replace=
chosen=
partial=
while (($#)); do
  case $1 in
    --replace) replace=1 ;;
    --without-missing-pictures) partial=1 ;;
    --version)
      [[ ${2:-} =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || stop "After --version comes a version, such as 0.3.0."
      chosen=$2
      shift
      ;;
    latest) wanted=latest ;;
    [0-9]*) wanted=$1 ;;
    *) stop "\"$1\" isn't known. Run it as: bun run server restore <time|latest> [--replace]" ;;
  esac
  shift
done
[[ -f $settings ]] || stop "deploy/$settings_name is missing."
need_outside

mkdir -p "$state" "$backups"
current=$(saved current)
version=${current:-0}
if [[ -n $current ]]; then setup_file=$state/setups/$(saved "versions/$current")/compose.yml; else setup_file=$PWD/compose.yml; fi
if [[ -n $wanted ]]; then
  exec 9>"$state/lock"
  flock --nonblock 9 || stop "A release or a backup is running. Nothing was changed. Try again when it is done."
  # What a restore or a night that was killed left behind, a whole dump perhaps.
  rm -rf "$state"/night.* "$state"/restore.*
fi

doing="Getting ready"
work=
# Set from the moment the site is stopped until release.sh has started it again. `database` says what is in it then.
restart=
database="as it was"
finish() {
  local status=$?
  # When the connection is gone, printing fails. The site has to come back all the same.
  set +e
  trap '' PIPE
  # Not by the status: a restore whose output was cut off ends here with 0.
  if [[ -n $restart ]]; then
    # Waits until it answers, so what is said here is true.
    if compose up --detach --no-deps --no-recreate --no-build --wait --wait-timeout 90 app >/dev/null 2>&1; then
      printf '\nThe database is %s, and the site is running again.\n' "$database" >&2
    else
      printf '\nThe database is %s, but the site did not start. Run: bun run release %s\n' "$database" "${current:-$target}" >&2
    fi
  fi
  ((status == 0)) || [[ -n $stopped ]] || printf '\nStopped. "%s" failed. The reason is above.\n' "$doing" >&2
  [[ -z $work ]] || rm -rf "$work"
}
trap finish EXIT
begin() {
  doing=$1
  step "$1"
}
work=$(mktemp -d "$state/restore.XXXXXX")

files_in backup:dumps/ >"$work/dumps" || stop "The storage outside can't be used. Check BACKUP_S3_ENDPOINT and the two keys in $(settings_home)."
{ grep -E '^[0-9]{8}-[0-9]{6}-[0-9]+\.[0-9]+\.[0-9]+\.dump ' "$work/dumps" || true; } | sort >"$work/names"
[[ -s $work/names ]] || stop "There is no backup in the storage outside."

if [[ -z $wanted ]]; then
  say "Backups, oldest first (times are UTC):"
  while read -r file size; do
    say "  ${file:0:15}   version $(sed -E 's/^.{16}(.*)\.dump$/\1/' <<<"$file")   $size bytes"
  done <"$work/names"
  say
  say "Bring one back with: bun run server restore latest, or: bun run server restore $(tail -n 1 "$work/names" | cut -c1-15)"
  exit 0
fi

begin "1. Which backup, and which version"
if [[ $wanted == latest ]]; then
  line=$(tail -n 1 "$work/names")
else
  line=$(awk -v start="$wanted" 'index($0, start) == 1' "$work/names" | tail -n 1)
  [[ -n $line ]] || stop "There is no backup of \"$wanted\". bun run server restore lists them. Nothing was changed."
fi
read -r name size <<<"$line"
need=${name:16}
need=${need%.dump}
say "dumps/$name. It needs version $need or newer."

at_least() { [[ $(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n 1) == "$2" ]]; }
has_image() { docker image inspect "patria-learn:$1" >/dev/null 2>&1; }
if [[ -n $chosen ]]; then
  at_least "$chosen" "$need" || stop "This backup is from version $need. Version $chosen is older and can't use it: take $need or newer. Nothing was changed."
  has_image "$chosen" || stop "There is no image of version $chosen on this machine. Release it first (bun run release $chosen), then restore again. Nothing was changed."
  target=$chosen
elif [[ -n $current ]] && at_least "$current" "$need" && has_image "$current"; then
  target=$current
elif has_image "$need"; then
  target=$need
else
  target=
  while read -r tag; do
    if [[ $tag =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] && at_least "$tag" "$need"; then target=$tag; fi
  done < <(docker images patria-learn --format '{{.Tag}}' | sort -V)
  [[ -n $target ]] || stop "This backup needs version $need or newer, and no such image is on this machine. Release such a version first (bun run release <version>), then restore again. Nothing was changed."
fi
say "It goes online with version $target."
version=$target
if [[ $(setting SITE_ADDRESS) == https://* ]]; then
  [[ -f certificates/site.pem && -f certificates/site.key ]] || stop "deploy/certificates/site.pem and site.key have to be there before the site can go online. A release brings them: bun run release <version>. Nothing was changed."
fi
compose run --rm --no-deps --pull never -T ops settings || stop "Fix these in $(settings_home). Nothing was changed."

begin "2. The dump"
prune_local
download=$work/dump
remote cat "backup:dumps/$name" >"$download"
if [[ $(stat -c %s "$download") != "$size" ]] || ! readable "$download"; then
  stop "This dump is damaged or didn't arrive in full. Nothing was changed. Try an earlier one: bun run server restore lists them."
fi
say "$size bytes, and all of it can be read."

begin "3. Its pictures"
dump_pictures "$download" >"$work/in-dump"
# Where each one is outside: in pictures/, or in the folder of the day it was deleted.
files_in backup:pictures/ >"$work/pictures"
remote lsf --recursive --files-only --format ps --separator ' ' backup:deleted/ >"$work/deleted"
awk '
  FILENAME == ARGV[1] { have[$1 " " $2] = "pictures"; next }
  FILENAME == ARGV[2] { split($1, part, "/"); key = part[2] " " $2
    if (have[key] != "pictures" && "deleted/" part[1] > have[key]) have[key] = "deleted/" part[1]; next }
  { print (have[$0] == "" ? "missing" : have[$0]), $1, $2 }
' "$work/pictures" "$work/deleted" "$work/in-dump" >"$work/sources"
awk '$1 == "missing" { print $2 }' "$work/sources" >"$work/missing"
if [[ -s $work/missing && -z $partial ]]; then
  stop "The backup lacks $(count "$work/missing") of its $(count "$work/in-dump") pictures: $(some "$work/missing"). Nothing was changed. To restore without them, add --without-missing-pictures to the bun run server restore command."
fi
say "$(($(count "$work/in-dump") - $(count "$work/missing"))) of $(count "$work/in-dump") are there."

begin "4. What is here now"
compose up --detach --no-build --no-recreate --wait --wait-timeout 90 db storage || stop "The database or the image storage doesn't start. Nothing was changed."
query >"$work/counts" <<'SQL'
select format('select %L, count(*) from public.%I', t, t) from unnest(array['members', 'courses', 'images']) as t
where to_regclass('public.' || t) is not null \gexec
SQL
rows=$(awk -F'|' '{ sum += $2 } END { print sum + 0 }' "$work/counts")
status=0
files_in images: >"$work/here" 2>"$work/errors" || status=$?
# 3: there is no bucket yet. Any other failure means we don't know what is there.
if ((status == 3)); then
  : >"$work/here"
elif ((status != 0)); then
  cat "$work/errors" >&2
  stop "The site's image storage can't be read. Nothing was changed."
fi
data=
# Files without a row, after a restore that didn't finish, are ours.
if ((rows > 0)) || { [[ -s $work/here && ! -f $state/restoring ]]; }; then data=1; fi
if [[ -n $data && -z $replace ]]; then
  stop "There is data here: $(tr '|\n' '  ' <"$work/counts")and $(count "$work/here") picture files. Nothing was changed. To put the backup in its place: bun run server restore ${name:0:15} --replace"
fi
if [[ -n $data ]]; then say "There is data here, and it gets replaced."; else say "Nothing that needs keeping."; fi
if [[ -n $(compose ps --quiet --status running app) ]]; then
  restart=1
  compose stop app
fi
if [[ -n $data ]]; then
  before=$backups/$(date -u +%Y%m%d-%H%M%S)-before-restore.dump
  compose run --rm --no-deps -T backup sh -c 'exec pg_dump --format=custom "$DATABASE_URL"' >"$before.part"
  readable "$before.part" || stop "The dump of what is here now can't be read back. Nothing was changed."
  mv "$before.part" "$before"
  say "What was here is in deploy/$before."
fi

begin "5. The pictures"
printf '%s\n' "$name" >"$state/restoring"
compose run --rm --no-deps --pull never -T ops storage
awk '$1 != "missing" { print $1 }' "$work/sources" | sort -u >"$work/folders"
while read -r folder; do
  awk -v folder="$folder" '$1 == folder { print $2 }' "$work/sources" |
    remote copy "backup:$folder/" images: --files-from - --checksum
done <"$work/folders"
files_in images: | sort >"$work/here"
awk '$1 != "missing" { print $2, $3 }' "$work/sources" | sort | comm -23 - "$work/here" >"$work/lost"
[[ ! -s $work/lost ]] || stop "These pictures didn't arrive: $(some "$work/lost"). The database wasn't changed. Run the same bun run server restore command again."
say "Copied."

begin "6. The database"
# pg_restore writes all of it as SQL first, so a dump that breaks off never reaches the database. Then one
# transaction drops what is there and puts the backup in. A picture that neither the backup nor this server has
# loses its row in the same transaction, or every later night would miss it and fail. One the server still has
# keeps its row, and the next night copies it outside again.
awk '$1 == "missing" { print $2, $3 }' "$work/sources" | sort | comm -23 - "$work/here" | cut -d' ' -f1 >"$work/gone"
mapfile -t lacking < <(grep -E '^[A-Za-z0-9_-]+$' "$work/gone" || true)
compose run --rm --no-deps -T backup sh -c '
  set -e
  cat >/tmp/dump
  pg_restore --no-owner --no-privileges --file=/tmp/restore.sql /tmp/dump
  for id; do printf "delete from public.images where id = \047%s\047;\n" "$id" >>/tmp/restore.sql; done
  psql "$DATABASE_URL" -X -q -o /dev/null -v ON_ERROR_STOP=1 --single-transaction \
    -c "set lock_timeout = 60000" -c "set client_min_messages = warning" \
    -c "drop schema if exists drizzle cascade" -c "drop schema public cascade" -c "create schema public" \
    -f /tmp/restore.sql
' sh "${lacking[@]}" <"$download" || stop "The database couldn't be restored. It is as it was before."
database="the backup"
rm -f "$state/restoring"
# This server now holds what is outside, so its nights may go there.
destination >"$state/backups-ours"
say "Done."

# Pictures uploaded after the backup have no row now. They move to the deleted ones, and go after 30 days.
awk '{ print $1 }' "$work/in-dump" >"$work/ids"
awk 'FILENAME == ARGV[1] { known[$1] = 1; next } !($1 in known) { print $1 }' "$work/ids" "$work/here" >"$work/extra"
if [[ -s $work/extra ]]; then
  if remote move images: "backup:deleted/$(date -u +%Y%m%d)/" --files-from - <"$work/extra"; then
    say "$(count "$work/extra") pictures that are newer than the backup moved to the deleted ones outside."
  else
    say "$(count "$work/extra") pictures that are newer than the backup are still in the image storage."
  fi
fi

begin "7. Version $target goes online"
# release.sh refuses the version that is online with other setup files than it went online with. deploy/ has those
# of a newer version after `release back`, so put back the ones that belong to it.
if [[ $target == "$current" ]]; then
  # A kept setup is one flat folder. Here, what only a server has lies in server/, as release.sh's setup_files say.
  for file in "$state/setups/$(saved "versions/$target")"/*; do
    case ${file##*/} in
      compose.server.yml | nginx.server.conf | cloudflare-origin-pull.pem) cp "$file" server/ ;;
      *) cp "$file" . ;;
    esac
  done
fi
# This script keeps the lock. release.sh starts the site itself.
restart=
LOCK_HELD=yes PATRIA_PROJECT=$project PATRIA_SETTINGS=$settings_name bash server/release.sh "$target" ||
  stop "The data is back, but the site didn't go online as version $target. The reason is above. When it's fixed: bun run release $target"

step "Restored dumps/$name."
say "Everyone has to sign in again."
say "Go through the requests for deletion since this backup was made: those members are back. For each of them:"
say "  bun run server forget-member <email>"
[[ ! -s $work/missing ]] || say "These pictures were not in the backup: $(tr '\n' ' ' <"$work/missing")"
[[ ! -s $work/gone ]] || say "This server didn't have them either, so they are removed from the database: $(tr '\n' ' ' <"$work/gone")"
