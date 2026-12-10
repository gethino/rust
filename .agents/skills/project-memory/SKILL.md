---
name: project-memory
description: Self-improvement loop for this repo — read recorded mistakes, best practices, and product decisions before working, route to the right Laravel for Rust skill and installed docs, verify with fast checks, and record new lessons afterwards. Load at the start of every task and whenever a mistake, user correction, or surprising framework behavior happens. This is Laravel for Rust (Axum + Tokio), never Laravel PHP.
---

# Project Memory & Self-Improvement

This app is **Laravel for Rust** (`laravel-rust` crate). Laravel PHP knowledge is a liability here: APIs look similar but differ. The only sources of truth are the installed framework docs, the skills in `.agents/skills/`, and this repo's code.

## 1. Before Any Work (≈30 seconds)

A SessionStart hook (`.claude/settings.json` → `scripts/session-start.sh`) prints `DECISIONS.md` and `LESSONS.md` into every new session, and `.claude/skills` links to `.agents/skills` so these skills are discoverable.


1. Read `LESSONS.md` and `DECISIONS.md` in this folder. Do not re-ask a decided question or repeat a recorded mistake.
2. Load the matching skill(s) — never work from memory:

| Task touches | Load skill |
| --- | --- |
| Any backend code, routes, handlers, config, actions | `writing-laravel-rust-apps` |
| Models, migrations, queries, factories, DB connections | `database-and-models` |
| Request bodies, query strings, custom rules | `validation-and-input` |
| Login, sessions, policies, permissions, invites | `auth-and-authorization` |
| Jobs, workflows, events, listeners, schedule | `queues-and-workflows` |
| Tests under `tests/` | `testing-laravel-rust-apps` |
| `resources/js/`, CSS, Inertia props | `inertia-frontend` |
| Upgrading laravel-rust, syncing the starter | `upgrading-laravel-rust` |

3. Search the installed docs for the exact API before writing it:

```sh
.agents/skills/project-memory/scripts/docs.sh "using_connection"     # grep all guides
.agents/skills/project-memory/scripts/docs.sh -f database.md         # print one guide
```

## 2. While Working

- If an API is not in the docs or the crate source, it does not exist. Read the crate source (`<docs>/../src`, sibling `laravel-rust-*` crates) rather than inventing it.
- Match sibling files first; the skeleton's patterns beat any outside example.
- Keep it no-bloat: no speculative abstractions, no unrequested files, no narrating comments.
- The app has real tenant data: migrations are forward-only. Never edit an existing migration or run `migrate:fresh` against production; add a new migration that backfills existing rows. Everything else may still be rewritten from the ground up when it is wrong or inefficient.
- No workarounds: if the docs don't offer an API, build on documented public APIs; never reach into the framework's internal crates.

## 3. Before Calling It Done

```sh
.agents/skills/project-memory/scripts/check.sh          # PHP-ism guard + fmt + clippy + tests + types
.agents/skills/project-memory/scripts/check.sh --quick  # PHP-ism guard + fmt + cargo check + types
```

`check.sh` fails on PHP-isms (`<?php`, `artisan`, `Illuminate\`, `$request`, `Route::get`, Blade, Eloquent, Composer) in tracked source. Fix the code, don't silence the guard.

## 4. After Work — Record What You Learned

Record when any of these happened: a compile/test failure caused by a wrong API guess, a user correction, a docs fact that surprised you, or a pattern worth reusing.

```sh
.agents/skills/project-memory/scripts/record.sh mistake  database "Tried X. Correct: Y." "database.md#anchor"
.agents/skills/project-memory/scripts/record.sh practice frontend "Wrap phones in <bdi dir=\"ltr\">." "DECISIONS.md"
.agents/skills/project-memory/scripts/record.sh decision tenancy "Current tenant lives in the session." "user, 2026-12-03"
```

`mistake` and `practice` go to `LESSONS.md`; `decision` goes to `DECISIONS.md`. Duplicates (same text) are rejected.

Rules for entries:

- One line, imperative, specific: wrong → right, with a source (doc file + anchor, file path, or "user").
- Only record what is **not already in a skill**. If it is in a skill, you didn't read the skill — that is the lesson.
- Curate: when an area in `LESSONS.md` exceeds ~10 entries, or a lesson recurs twice, promote it into the relevant skill's `SKILL.md` and delete it here. Remove entries proven wrong.
- Never record secrets, credentials, or personal data.

## 5. Reviews Survive Limits and Restarts

Review findings are expensive; a usage limit, session restart or container reset must never lose them. `REVIEWS.md` is the
durable queue (committed), and `session-start.sh` prints its open findings at the start of every session.

1. **Save the moment reviewers report.** In a review workflow, put a barrier after the reviewers and before verification,
   and have a cheap agent (or you) run `scripts/review-save.sh <run>/journal.jsonl "<section title>" <run-id>`, then
   `git add .agents/skills/project-memory/REVIEWS.md && git commit && git push` — before any verifier or fixer starts.
   Outside a workflow, write findings to `REVIEWS.md` yourself, same format, and commit.
2. **Mark progress as it happens.** Fixed → `[x]`; refuted by verification → `[-] … (refuted: one-line reason)`. Commit with
   the fix. When a run's section is all `[x]`/`[-]`, delete the section.
3. **After a limit or restart.** Same session: resume the workflow with `resumeFromRunId` (cached reviewer results replay).
   New session or container: the run is gone — work from the open `[ ]` entries in `REVIEWS.md` (verify, then fix), never
   re-review from scratch and never treat unverified findings as rejected.

## 6. In-Flight Work Survives Limits and Restarts

Workflow agents edit the working tree without committing, and a container reset loses uncommitted files. Whenever a build
or fix workflow is running, keep `scripts/checkpoint.sh "<label>"` running in the background (it commits and pushes
`WIP checkpoint: <label>` every 10 minutes when the tree changed); restart it when it ends while agents still run. WIP
commits on `staging` are expected; the finished state lands in a normal commit. After a limit or restart: same session →
resume the workflow with `resumeFromRunId` (tell re-run agents the tree already holds partial work: continue it, don't
restart); new session → `git log` shows the last checkpoint; continue from the tree and the spec (copied to `specs/`), never from scratch.

## 7. Stay Current With Upstream

This app was forked from `laravel/rust` (the starter, branch `0.x`) and runs on the `laravel-rust` crate. `session-start.sh`
runs `scripts/upstream.sh` every session: it compares the installed `laravel-rust` with the newest crates.io release and lists
`laravel/rust` commits after the SHA in `UPSTREAM` (the last one we synced). When it says BEHIND:

1. Finish or checkpoint in-flight work first (never upgrade under a running build/fix workflow — they touch the same files).
2. Framework release → follow `.agents/skills/upgrading-laravel-rust/SKILL.md` (read the new `docs/upgrade.md`, apply every
   applicable item oldest → newest), then fix our own code, skills and LESSONS that mention changed APIs.
3. Starter commits → read each (`git show <sha>` after the script's fetch, ref `upstream/0.x`) and port what applies to us
   (skills, `.gitignore`, `src/app.rs` patterns); skip what does not (welcome page, examples we replaced) and say why in the commit.
4. Verify with `check.sh`, `npm run check` and the browser flow; write `git rev-parse upstream/0.x` into `UPSTREAM`; commit
   as one "Sync upstream" commit; record a DECISIONS/LESSONS entry for any behaviour change.
