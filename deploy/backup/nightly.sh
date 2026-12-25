#!/usr/bin/env bash
# The nightly backup: the database and the pictures, to the storage outside this server. Needs only bash and Docker.
#
#   deploy/backup/nightly.sh           back up. From the PC: bun run server nightly
#   deploy/backup/nightly.sh --adopt   the same, also when the backups outside were made by another server: this one's
#                               data is the right one. From the PC: bun run server nightly --adopt
#
# Exit code 0 and the sign of life only when all of it worked. The dump is sent first, because it only adds.
# Nothing outside is moved or deleted before the site's own pictures are all there. docs/decisions/015-backups.md
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source-path=SCRIPTDIR source=backup-lib.sh
. ./backup/backup-lib.sh

adopt=
if [[ ${1:-} == --adopt ]]; then
  adopt=1
  shift
fi
[[ $# -eq 0 ]] || stop "Run it as: bun run server nightly, or: bun run server nightly --adopt"
[[ -f $settings ]] || stop "deploy/$settings_name is missing."

mkdir -p "$state" "$backups"
exec 9>"$state/lock"
if ! flock --nonblock 9; then
  say "A release or another backup is running. Waiting for it."
  flock --wait "${PATRIA_WAIT:-3600}" 9 || stop "It is still running. No backup this time."
fi

doing="Getting ready"
work=
finish() {
  local status=$?
  [[ -z $work ]] || rm -rf "$work"
  if ((status != 0)); then
    [[ -n $stopped ]] || printf '\nStopped. "%s" failed. The reason is above.\n' "$doing" >&2
    printf 'The night failed, so no sign of life was sent. The site keeps running.\n' >&2
  fi
}
trap finish EXIT
begin() {
  doing=$1
  step "$1"
}

say "Backup of $(date -u '+%Y-%m-%d %H:%M') UTC"
version=$(saved current)
[[ -n $version ]] || stop "No version is online on this server yet, so there is nothing to back up."
setup_file=$state/setups/$(saved "versions/$version")/compose.yml
# What a night or a restore that was killed left behind, a whole dump perhaps. We hold the lock, so neither runs.
rm -rf "$state"/night.* "$state"/restore.*
work=$(mktemp -d "$state/night.XXXXXX")
prune_local
need_outside

begin "Looking at the storage outside"
files_in backup:dumps/ >"$work/dumps" || stop "The storage outside can't be used. Check BACKUP_S3_ENDPOINT and the two keys in $(settings_home), and that the bucket is there."
# A new server, or one whose restore didn't finish, has nothing or little. A night from it would push that over
# the real backups.
if [[ -s $work/dumps && $(saved backups-ours) != "$(destination)" && -z $adopt ]]; then
  stop "There are backups outside that this server didn't make and didn't restore. Nothing was changed there. On a new server: bun run server restore latest. When this server's data is the right one: bun run server nightly --adopt"
fi
say "$(count "$work/dumps") dumps are there."

begin "1. The database"
compose run --rm --no-deps -T backup sh -c 'exec pg_dump --format=custom --exclude-table-data=sessions --exclude-table-data=verifications "$DATABASE_URL"' >"$work/dump"
readable "$work/dump" || stop "The dump can't be read back, so it doesn't count. Nothing was sent."
dump_pictures "$work/dump" >"$work/in-dump"
name=$(date -u +%Y%m%d-%H%M%S)-$version.dump
size=$(stat -c %s "$work/dump")
# First to a waiting place. Only what came back the same gets a place among the dumps, where a lock can keep
# it from being deleted. Whatever an earlier night left there is half a backup.
remote purge backup:incoming/ 2>/dev/null || true
remote rcat --size "$size" "backup:incoming/$name" <"$work/dump"
remote cat "backup:incoming/$name" >"$work/back"
cmp -s "$work/dump" "$work/back" || stop "The dump that came back from outside isn't the one that was sent. It doesn't count as a backup."
# From here on the backups outside are this server's. Not before: nonsense can look like an empty storage.
destination >"$state/backups-ours"
remote copyto "backup:incoming/$name" "backup:dumps/$name"
there=$(files_in "backup:dumps/" | awk -v name="$name" '$1 == name { print $2 }')
[[ $there == "$size" ]] || stop "dumps/$name isn't complete outside (${there:-no} bytes of $size)."
remote deletefile "backup:incoming/$name"
say "dumps/$name, $size bytes, sent and compared."

# Only now: a lost picture must not keep the database from being backed up. From here on things move and go.
begin "2. The pictures the database knows are all in the site's storage"
query <<<"select id || ' ' || bytes from images" | sort >"$work/known"
files_in images: | sort >"$work/site"
comm -23 "$work/known" "$work/site" >"$work/lost"
[[ ! -s $work/lost ]] || stop "The site's storage lacks $(count "$work/lost") of the $(count "$work/known") pictures the database knows, or has another size of them: $(some "$work/lost"). The database was backed up. No picture outside was moved, and nothing was deleted."
say "All $(count "$work/known") are there."

begin "3. The pictures"
today=$(date -u +%Y%m%d)
if ! remote sync images: backup:pictures --checksum --backup-dir "backup:deleted/$today" --log-level INFO --stats 0 2>"$work/sync"; then
  tail -n 20 "$work/sync" >&2
  stop "Copying the pictures outside failed."
fi
say "Copied $(grep -c ': Copied' "$work/sync" || true), moved to deleted/$today: $(grep -c 'into backup dir' "$work/sync" || true)."

begin "4. Every picture of this dump is outside"
files_in backup:pictures/ | sort >"$work/outside"
comm -23 "$work/in-dump" "$work/outside" >"$work/lost"
if [[ -s $work/lost ]]; then
  # One that was removed from the site since the dump is in deleted/, and a restore looks there too.
  query <<<"select id || ' ' || bytes from images" | sort >"$work/known"
  comm -12 "$work/lost" "$work/known" >"$work/really-lost"
  [[ ! -s $work/really-lost ]] || stop "The copy outside lacks $(count "$work/really-lost") pictures the database knows, or has another size of them: $(some "$work/really-lost")"
fi
say "All $(count "$work/in-dump") are there, with the right size."

begin "5. Deleting what is older than $keep_days days"
limit=$(date -u -d "$keep_days days ago" +%Y%m%d)
files_in backup:dumps/ >"$work/dumps"
# Newest first by name, which starts with the time. Only names this script gives are ever deleted.
{ grep -E '^[0-9]{8}-[0-9]{6}-[0-9]+\.[0-9]+\.[0-9]+\.dump ' "$work/dumps" || true; } | cut -d' ' -f1 | sort -r >"$work/names"
old=0
while read -r file; do
  [[ ${file:0:8} > $limit ]] && continue
  remote deletefile "backup:dumps/$file" </dev/null
  old=$((old + 1))
done < <(tail -n +$((keep_dumps + 1)) "$work/names")
remote lsf --dirs-only backup:deleted/ >"$work/days"
folders=0
while read -r folder; do
  folder=${folder%/}
  [[ $folder =~ ^[0-9]{8}$ && ! $folder > $limit ]] || continue
  remote purge "backup:deleted/$folder" </dev/null
  folders=$((folders + 1))
done <"$work/days"
say "Deleted $old old dumps and $folders old folders of deleted pictures."

begin "6. Unused pictures, and the sign of life"
compose run --rm --no-deps --pull never -T ops clean-up
if [[ -z $(setting BACKUP_ALIVE_URL) ]]; then
  say "BACKUP_ALIVE_URL is empty, so nobody gets a mail when a night stops working."
else
  # The address is a secret: it is in the container's environment and never printed.
  # shellcheck disable=SC2016  # The container expands it, so the address is never on this command line.
  answer=$(compose run --rm --no-deps -T --entrypoint sh rclone -c '
    for try in 1 2 3 4 5; do wget -q -T 10 -O - "$BACKUP_ALIVE_URL" 2>/dev/null && exit 0; sleep 3; done; exit 1') ||
    stop "The backup worked, but its sign of life couldn't be sent. Check BACKUP_ALIVE_URL in $(settings_home)."
  # healthchecks.io answers 200 to an address that doesn't exist: "OK (not found)".
  [[ $answer != *"not found"* ]] || stop "The backup worked, but the service doesn't know the address in BACKUP_ALIVE_URL. Copy it again into $(settings_home)."
  say "Sign of life sent."
fi
step "The backup is complete."
