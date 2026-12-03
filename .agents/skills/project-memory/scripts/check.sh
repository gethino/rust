#!/usr/bin/env sh
# Fast verification: PHP-ism guard, then Rust + frontend checks. --quick skips clippy/tests.
set -eu
root=$(git rev-parse --show-toplevel); cd "$root"

php='<\?php|php artisan|\bartisan\b|Illuminate\\|\$request|\$this->|Route::(get|post|put|patch|delete|resource)|\.blade\.php|Eloquent|composer (require|install)'
if git ls-files -- src tests database resources routes 2>/dev/null | xargs -r grep -nE "$php" 2>/dev/null; then
    echo "✗ PHP-isms found above. This is Laravel for Rust — fix them." >&2; exit 1
fi
echo "✓ no PHP-isms"

cargo fmt --check
if [ "${1:-}" = "--quick" ]; then
    cargo check --all-targets --quiet
else
    cargo clippy --all-targets --quiet -- -D warnings
    cargo test --quiet
fi
[ -d node_modules ] && npm run --silent types:check
echo "✓ all checks passed"
