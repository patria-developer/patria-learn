#!/usr/bin/env bash
# Says `site=yes` when a change between two commits can change what the site serves or how it is tested by clicking,
# and `site=no` when it only touches docs, the release and server scripts or their tests.
# When the two commits can't be compared, such as on a branch's first push, it says yes.
set -euo pipefail
base=${1:-} head=${2:-HEAD}
reaches='^(packages/|e2e/|deploy/(Dockerfile|compose\.yml|nginx\.conf|settings\.example\.env|practice/)|playwright\.config\.ts$|package\.json$|bun\.lock$|\.dockerignore$|scripts/(sample|tests/site)\.ts$|scripts/lib/stack\.ts$|\.github/)'
if [[ -z $base || $base =~ ^0+$ ]] || ! files=$(git diff --name-only "$base...$head" 2>/dev/null); then
  echo "site=yes"
  exit 0
fi
# A quick test of its own can't change the site: the quick tests ran it.
if grep -Ev '\.test\.tsx?$' <<<"$files" | grep -Eq "$reaches"; then echo "site=yes"; else echo "site=no"; fi
