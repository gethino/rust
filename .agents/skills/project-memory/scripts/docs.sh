#!/usr/bin/env sh
# Search or print the installed Laravel for Rust docs (version-matched).
set -eu
root=$(git rev-parse --show-toplevel)
cache="$root/target/.laravel-docs-path"
# Re-resolve when Cargo.lock is newer than the cache, so an upgrade never reads the old version's docs.
if [ -f "$cache" ] && [ "$cache" -nt "$root/Cargo.lock" ] && [ -d "$(cat "$cache")" ]; then
    docs=$(cat "$cache")
else
    docs=$(node "$root/.agents/skills/writing-laravel-rust-apps/scripts/docs-path.mjs")
    mkdir -p "$root/target" && printf '%s' "$docs" > "$cache"
fi
case "${1:-}" in
    "") echo "$docs"; ls "$docs" ;;
    -f) cat "$docs/${2:?usage: docs.sh -f guide.md}" ;;
    *) grep -rn -i --include='*.md' -- "$1" "$docs" | sed "s#$docs/##" | head -n "${2:-60}" ;;
esac
