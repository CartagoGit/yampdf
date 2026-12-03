---
id: c-e3cb2951
title: "Release v0.2.0: executable core S1-S4 (contract, planner, styles, PDF ops, compose, save)"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T05:02:36.883Z
last-transition-id: 276613a5-e2e8-4fe4-846b-0a3a44b37490
last-correlation-id: 276613a5-e2e8-4fe4-846b-0a3a44b37490
last-transition-from: in-progress
last-transition-at: 2026-12-03T05:09:20.595Z
shipped-in:
  - "67b9a858e4e5"
---

# c-e3cb2951 — Release v0.2.0: executable core S1-S4 (contract, planner, styles, PDF ops, compose, save)

## goal

Cut the second minor per PROJECT-POLICY §2 (owner-authorized patch/minor cadence): bump version to 0.2.0, changelog entry for the S1 core + S2 styles + S3 PDF backend/repeat + S4 compose/save surface, then validated PR develop->main, tag on main, rehydrate develop.

## why

Since 0.1.1 the repo gained an executable provisional core: 69 tests, functional API render/renderBatch/repeat/merge/split/inspect/compose/save, real Dart Sass, qpdf+pypdf pure-PDF ops with no engine. That is a minor-worthy feature set even pre-alpha (no packages published yet).

## non-goals

- No npm/PyPI/Packagist publication (S5+)
- No claim of production readiness (still pre-alpha, provisional contract v0)

## slices

- global_gate: none

### S1 — Version bump + changelog + release execution
- **Status**: done
- **Files**: `package.json`, `CHANGELOG.md`
- **Gate**: none
- **Decisions**: release.script.ts open/finish mechanism unchanged; tag only on main
- acceptance:
  - "`bun run validate` exits 0 with version 0.2.0 and changelog entry; v0.2.0 tag exists on origin/main after validated PR and develop rehydrated ff"
- shipped-in: `67b9a858e4e5`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at 67b9a858e4e5, validate exit 0 and tests 69/69 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree: validate PASS, package.json 0.2.0, CHANGELOG [0.2.0] entry honest pre-alpha; PR#3 MERGED (CI gate+GitGuardian green), v0.2.0 t… — initial premature tag on stale main was deleted and re-created on the PR merge commit; follow-up guard x-e23d4cf2 prevents recurrence

## acceptance

- `bun run validate` exits 0 with version 0.2.0 and changelog entry; v0.2.0 tag exists on origin/main after validated PR and develop rehydrated ff
