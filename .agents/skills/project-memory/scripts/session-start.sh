#!/usr/bin/env sh
# SessionStart hook: put this repo's memory in front of every new session.
set -eu
dir=$(cd "$(dirname "$0")/.." && pwd)
echo "This is a Laravel for Rust app (never Laravel PHP). Follow .agents/skills/project-memory/SKILL.md: read the skills, search docs with scripts/docs.sh, verify with scripts/check.sh, record lessons with scripts/record.sh."
echo
cat "$dir/DECISIONS.md"
echo
cat "$dir/LESSONS.md"
if grep -q '^- \[ \]' "$dir/REVIEWS.md" 2>/dev/null; then
    echo
    echo "# Open review findings (details in .agents/skills/project-memory/REVIEWS.md — verify/fix these before new work)"
    echo
    grep '^- \[ \]' "$dir/REVIEWS.md"
fi
echo
"$dir/scripts/upstream.sh" || true
