#!/usr/bin/env bash
# The sign of life, every 5 minutes by patria-alive.timer. It goes to ALIVE_URL only when the site answers at
# its public address with a working database and image storage, and the disk is under 90 % full. When the signs
# stop, the service behind ALIVE_URL mails the owner. That also covers a dead server, DNS and Cloudflare.
#
#   timers/alive.sh          what the timer runs
#   timers/alive.sh --first  send the site's sign now, whatever the site does, and show what the service answers.
#                            The backup's sign is only ever sent by nightly.sh, after a backup that worked.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

say() { printf '%s\n' "$*"; }
setting() {
  local line
  line=$(grep -E "^$1=" server.env 2>/dev/null | tail -n 1 || true)
  line=${line#*=}
  line=${line%$'\r'}
  line=${line#\"}
  line=${line%\"}
  line=${line#\'}
  printf '%s' "${line%"'"}"
}
# A plain GET: every such service takes that. Prints the answer. The address is a secret, so it is never printed.
send() { curl -fsS --max-time 10 --retry 5 "$1"; }
# healthchecks.io answers 200 to an address that doesn't exist: "OK (not found)".
unknown() { [[ $1 == *"not found"* ]]; }

if [[ ${1:-} == --first ]]; then
  url=$(setting ALIVE_URL)
  if [[ -z $url ]]; then
    say "  ALIVE_URL is empty, so nobody gets a mail when the site is down."
  elif ! answer=$(send "$url" 2>/dev/null); then
    say "  ALIVE_URL: the sign couldn't be sent. Check the address."
  elif unknown "$answer"; then
    say "  ALIVE_URL: THE SERVICE DOESN'T KNOW THIS ADDRESS. It answered \"${answer:0:60}\". Copy it again."
  else
    say "  ALIVE_URL: sent, and the service answered \"${answer:0:60}\". Its page should show the check \"Site\" in green."
  fi
  exit 0
fi

url=$(setting ALIVE_URL)
if [[ -z $url ]]; then
  say "ALIVE_URL is empty, so nothing is sent."
  exit 0
fi
site=$(setting SITE_ADDRESS)
quiet() {
  say "No sign of life: $*"
  exit 1
}
# Without -f: a site that says what is wrong answers 503, and that answer is wanted.
health=$(curl -sS --max-time 20 "$site/api/health") || quiet "$site/api/health doesn't answer."
[[ $health == *'"database":true'* && $health == *'"images":true'* ]] || quiet "$site/api/health says something doesn't work: ${health:0:200}"
for folder in / /var/lib/docker /var/lib/containerd; do
  [[ -d $folder ]] || continue
  used=$(df --output=pcent "$folder" | tail -n 1 | tr -dc '0-9')
  ((used < 90)) || quiet "the disk of $folder is $used % full."
done
answer=$(send "$url") || quiet "the service behind ALIVE_URL can't be reached."
! unknown "$answer" || quiet "the service doesn't know the address in ALIVE_URL."
