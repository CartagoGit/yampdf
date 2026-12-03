---
id: c-e3cb2951
title: "Release v0.2.0: executable core S1-S4 (contract, planner, styles, PDF ops, compose, save)"
kind: chore
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T05:02:36.883Z
last-transition-id: 5318c19a-9304-469d-899d-184d9654a7a8
last-correlation-id: 5318c19a-9304-469d-899d-184d9654a7a8
last-transition-from: ready
last-transition-at: 2026-12-03T05:02:55.667Z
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
- **Status**: pending
- **Files**: `package.json`, `CHANGELOG.md`
- **Gate**: none
- **Decisions**: release.script.ts open/finish mechanism unchanged; tag only on main
- acceptance:
  - "`bun run validate` exits 0 with version 0.2.0 and changelog entry; v0.2.0 tag exists on origin/main after validated PR and develop rehydrated ff"

## acceptance

- `bun run validate` exits 0 with version 0.2.0 and changelog entry; v0.2.0 tag exists on origin/main after validated PR and develop rehydrated ff
