#!/usr/bin/env sh
# Is this app behind upstream? Compares the installed laravel-rust with the newest on crates.io, and lists laravel/rust
# (the starter this app was forked from) commits after the last synced one recorded in UPSTREAM. Never fails: offline → says so.
dir=$(cd "$(dirname "$0")/.." && pwd); root=$(cd "$dir/../../.." && pwd)
installed=$(awk '/^name = "laravel-rust"$/{getline; gsub(/version = |"/,""); print; exit}' "$root/Cargo.lock" 2>/dev/null)
latest=$(curl -fsS --max-time 5 https://index.crates.io/la/ra/laravel-rust 2>/dev/null \
    | python3 -I -c 'import sys,json
v=[json.loads(l) for l in sys.stdin if l.strip()]
v=[x["vers"] for x in v if not x.get("yanked") and "-" not in x["vers"]]
print(max(v, key=lambda s: tuple(map(int, s.split(".")))) if v else "")' 2>/dev/null)
synced=$(cat "$dir/UPSTREAM" 2>/dev/null | head -1)
if timeout 15 git -C "$root" fetch -q https://github.com/laravel/rust +0.x:refs/remotes/upstream/0.x 2>/dev/null; then
    pending=$(git -C "$root" log --oneline "${synced:-HEAD}..refs/remotes/upstream/0.x" 2>/dev/null)
else
    pending="?"
fi
if [ -z "$latest" ] || [ "$pending" = "?" ]; then
    echo "# Upstream: could not check (offline?). Installed laravel-rust $installed. Run scripts/upstream.sh later."
elif [ "$latest" != "$installed" ] || [ -n "$pending" ]; then
    echo "# Upstream: this app is BEHIND — sync before new work (SKILL.md §7)"
    [ "$latest" != "$installed" ] && echo "- laravel-rust $installed installed, $latest released → upgrade with the upgrading-laravel-rust skill"
    [ -n "$pending" ] && echo "- laravel/rust commits not synced (after ${synced%"${synced#???????}"}):" && echo "$pending" | sed 's/^/  - /'
else
    echo "# Upstream: up to date (laravel-rust $installed; laravel/rust synced to ${synced%"${synced#???????}"})."
fi
