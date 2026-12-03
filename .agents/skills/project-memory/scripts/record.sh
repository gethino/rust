#!/usr/bin/env sh
# Append a lesson or decision: record.sh <mistake|practice|decision> <area> "<text>" [source]
set -eu
kind=${1:?kind: mistake|practice|decision}; area=${2:?area}; text=${3:?text}; source=${4:-}
dir=$(cd "$(dirname "$0")/.." && pwd)
case "$kind" in
    mistake|practice) file="$dir/LESSONS.md" ;;
    decision) file="$dir/DECISIONS.md" ;;
    *) echo "kind must be mistake, practice, or decision" >&2; exit 1 ;;
esac
if grep -qF -- "$text" "$file"; then echo "already recorded in $(basename "$file")"; exit 0; fi
line="- [$kind] [$area] $text"
[ -n "$source" ] && line="$line — $source"
printf '%s\n' "$line" >> "$file"
echo "recorded in $(basename "$file"): $line"
