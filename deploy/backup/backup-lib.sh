# shellcheck shell=bash
# shellcheck disable=SC2034  # What is set here is used by the scripts that read it.
# What nightly.sh and restore.sh share. Read with `.`, after `cd` into the folder above this one, where server.env lies. Don't run it.

export LC_ALL=C
umask 077

project=${PATRIA_PROJECT:-patria-learn}
settings_name=${PATRIA_SETTINGS:-server.env}
settings=$PWD/$settings_name
state=state/$project
backups=backups/$project
# Backups are gone after this many days, which /privacy says. The newest dumps always stay.
keep_days=30
keep_dumps=7
# Set by the script that reads this: the version whose setup Docker is run with.
version=
setup_file=

say() { printf '%s\n' "$*"; }
step() { printf '\n%s\n' "$*"; }
stopped=
stop() {
  stopped=1
  printf '\nStopped. %s\n' "$*" >&2
  exit 1
}
saved() { if [[ -f $state/$1 ]]; then cat "$state/$1"; fi; }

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
# Where the backups go, to tell two places apart. No key in it.
destination() { printf '%s %s' "$(setting BACKUP_S3_ENDPOINT)" "$(setting BACKUP_S3_BUCKET)"; }
# Where the owner changes a setting. On a server a release writes server.env anew.
settings_home() {
  if [[ $(setting SITE_ADDRESS) == https://* ]]; then
    printf 'deploy/online.env on your PC, then release again'
  else
    printf 'deploy/%s' "$settings_name"
  fi
}
need_outside() {
  local name
  for name in BACKUP_S3_ENDPOINT BACKUP_S3_ACCESS_KEY_ID BACKUP_S3_SECRET_ACCESS_KEY; do
    [[ -n $(setting "$name") ]] || stop "$name is empty in deploy/$settings_name, so there is no storage outside this server. Fill it in in $(settings_home)."
  done
}

compose() {
  APP_VERSION=$version SETTINGS_FILE=$settings docker compose --progress quiet --project-name "$project" \
    --env-file "$settings" --file "$setup_file" --file "$PWD/backup/compose.backup.yml" "$@"
}
# rclone in its own container. `images:` is the site's storage, `backup:` the one outside.
remote() { compose run --rm --no-deps -T rclone "$@"; }
# One line per file: its name and its size.
files_in() { remote lsf --files-only --format ps --separator ' ' "$@"; }
# Runs SQL from stdin in the site's database and prints the rows.
query() { compose run --rm --no-deps -T backup sh -c 'exec psql "$DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1'; }
# Whether all of a dump can be read. $1: the file.
readable() { compose run --rm --no-deps -T backup pg_restore --file=/dev/null <"$1"; }
# The pictures a dump knows, one per line: id and bytes. $1: the file.
dump_pictures() {
  compose run --rm --no-deps -T backup pg_restore --data-only --table=images --file=- <"$1" | awk '
    /^COPY / {
      columns = $0; sub(/^[^(]*\(/, "", columns); sub(/\).*/, "", columns)
      count = split(columns, name, ", ")
      for (i = 1; i <= count; i++) { if (name[i] == "id") id = i; if (name[i] == "bytes") bytes = i }
      copying = 1; next
    }
    copying && $0 == "\\." { copying = 0; next }
    copying { split($0, field, "\t"); print field[id], field[bytes] }
  ' | sort
}
# The first few names of a list, for a message. $1: the file.
some() { head -n 5 "$1" | cut -d' ' -f1 | tr '\n' ' '; }
count() { wc -l <"$1" | tr -d ' '; }
# Deletes dumps kept on this server that are older than 30 days, by the date in their name.
prune_local() {
  local file name limit
  limit=$(date -u -d "$keep_days days ago" +%Y%m%d)
  for file in "$backups"/*.dump "$backups"/*.part; do
    name=${file##*/}
    [[ -f $file && $name =~ ^[0-9]{8}- && ! ${name:0:8} > $limit ]] || continue
    rm -f "$file"
    say "Deleted deploy/$file: older than $keep_days days."
  done
}
