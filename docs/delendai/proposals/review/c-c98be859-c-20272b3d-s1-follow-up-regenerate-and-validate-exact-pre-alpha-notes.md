---
id: c-c98be859
title: "c-20272b3d S1 follow-up: Regenerate and validate exact pre-alpha notes"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-13
follows: c-20272b3d S1
---

# c-c98be859 — c-20272b3d S1 follow-up: Regenerate and validate exact pre-alpha notes

## goal

Meet the criteria mai-code-2-flash found unmet in c-20272b3d S1:

- `bun run release:plan --json` reports the exact work candidate and version 0.19.0 pre-alpha with no blockers.: G15 plan reported baseline 8bf08a948ff3, target 6fc306c4b742, project 0.20.0 -> 0.20.1 pre-alpha, blockers [], so it is not the exact 0.19.0 pre-alpha plan required.
- `bun tools/scripts/release/engine/prepare.script.ts --json` generates exact release notes and produces identical file bytes on the second run, with unchanged component versions and registry publication state.: both runs were byte-idempotent by changes=[], but they projected 0.20.1, not 0.19.0 pre-alpha; unchanged component/registry state was confirmed.

## why

The review of c-20272b3d S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-20272b3d: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Regenerate and validate exact pre-alpha notes
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run release:plan --json` reports the exact work candidate and version 0.19.0 pre-alpha with no blockers. — proven by a spec `delendai work deliver` runs"
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` generates exact release notes and produces identical file bytes on the second run, with unchanged component versions and registry publication state. — proven by a spec `delendai work deliver` runs"
- shipped-in: `5f659fb4de34`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun run release:plan --json` reports the exact work candidate and version 0.19.0 pre-alpha with no blockers.
- `bun tools/scripts/release/engine/prepare.script.ts --json` generates exact release notes and produces identical file bytes on the second run, with unchanged component versions and registry publication state.
