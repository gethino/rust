#!/usr/bin/env sh
# Save a workflow run's reviewer findings to REVIEWS.md so limits/restarts can't lose them:
#   review-save.sh <journal.jsonl> "<section title>" [run-id]
# Appends one `- [ ]` entry per new finding (deduped by title within the file), then commit + push.
set -eu
journal=${1:?journal.jsonl of the workflow run}; title=${2:?section title}; run=${3:-}
dir=$(cd "$(dirname "$0")/.." && pwd)
python3 -I - "$journal" "$title" "$run" "$dir/REVIEWS.md" <<'PY'
import json, sys
journal, title, run, path = sys.argv[1:5]
text = open(path).read()
order = {'high': 0, 'medium': 1, 'low': 2}
found = []
for line in open(journal):
    entry = json.loads(line)
    result = entry.get('result') if entry.get('type') == 'result' else None
    if isinstance(result, dict) and isinstance(result.get('findings'), list):
        found += result['findings']
new, titles = [], set()
for f in sorted(found, key=lambda f: order.get(f.get('severity'), 3)):
    if f['title'] in titles or f"] {f['title']} —" in text:
        continue
    titles.add(f['title'])
    loc = f.get('file', '?') + (f":{f['line']}" if f.get('line') else '')
    lines = [f"- [ ] [{f.get('severity', '?')}] {f['title']} — `{loc}`"]
    lines += [f"  - {k}: {' '.join(str(f[k]).split())}" for k in ('problem', 'scenario', 'fix') if f.get(k)]
    new.append('\n'.join(lines))
if new:
    header = f"\n## {title}\n" + (f"\nWorkflow run `{run}` (same-session resume: `resumeFromRunId`).\n" if run else '') + '\n'
    with open(path, 'a') as out:
        out.write(('' if f"## {title}\n" in text else header) + '\n'.join(new) + '\n')
print(f"saved {len(new)} new finding(s) to REVIEWS.md")
PY
