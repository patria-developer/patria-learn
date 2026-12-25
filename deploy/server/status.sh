#!/usr/bin/env bash
# How the server is doing, in one screen. From the PC: bun run server status
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.." || exit
project=${PATRIA_PROJECT:-patria-learn}
say() { printf '%s\n' "$*"; }

say "Version online: $(cat "state/$project/current" 2>/dev/null || say none)"
say "Version before: $(cat "state/$project/previous" 2>/dev/null || say none)"
address=$(sed -n 's/^WEB_ADDRESS=//p' server.env 2>/dev/null | tail -n 1 | tr -d '\r"')
say "Health:         $(curl -sS --max-time 15 "http://${address:-127.0.0.1:4200}/api/health" 2>&1)"
say
docker ps --all --filter "label=com.docker.compose.project=$project" --format 'table {{.Names}}\t{{.Status}}'
say
df -h / | awk 'NR == 2 { print "Disk:           " $5 " full, " $4 " free" }'
free -h | awk '/^Mem:/ { print "Memory:         " $7 " of " $2 " free" }'
[[ ! -f /var/run/reboot-required ]] || say "A restart for an update is due at 04:30."
say
for job in nightly alive; do
  last=$(systemctl show "patria-$job.service" --property=ExecMainStartTimestamp --value)
  result=$(systemctl show "patria-$job.service" --property=Result --value)
  next=$(systemctl show "patria-$job.timer" --property=NextElapseUSecRealtime --value)
  if [[ -z $last ]]; then
    say "$job: hasn't run since the server started. Next: ${next:-not planned}"
  else
    say "$job: last run $last, $result. Next: ${next:-not planned}"
  fi
done
