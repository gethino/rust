#!/usr/bin/env sh
# Keep agents' uncommitted work safe while a build/fix workflow runs:
#   checkpoint.sh "<label>" [minutes=10] [rounds=12]
# Every N minutes, if the tree changed, commit everything as "WIP checkpoint: <label>" and push to the current branch.
# The finished work lands in a normal commit afterwards; WIP commits may not pass checks.
set -u
label=${1:?label, e.g. "Phase 5 build"}; every=${2:-10}; rounds=${3:-12}
cd "$(git rev-parse --show-toplevel)"
branch=$(git rev-parse --abbrev-ref HEAD)
i=0
while [ "$i" -lt "$rounds" ]; do
  sleep $((every * 60)); i=$((i + 1))
  [ -z "$(git status --porcelain)" ] && continue
  git add -A && git commit -qm "WIP checkpoint: $label

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01R8F4q6eNqpRqNna6B9jWr3" || continue
  for wait in 2 4 8 16; do git push -q origin "$branch" && break; sleep "$wait"; done
  echo "$(date -u +%H:%M) checkpoint $(git rev-parse --short HEAD)"
done
