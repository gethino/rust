#!/usr/bin/env sh
# SessionStart hook: put this repo's memory in front of every new session.
set -eu
dir=$(cd "$(dirname "$0")/.." && pwd)
echo "This is a Laravel for Rust app (never Laravel PHP). Follow .agents/skills/project-memory/SKILL.md: read the skills, search docs with scripts/docs.sh, verify with scripts/check.sh, record lessons with scripts/record.sh."
echo
cat "$dir/DECISIONS.md"
echo
cat "$dir/LESSONS.md"
