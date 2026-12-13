---
id: x-455ba82e
title: "x-afa113fa S1 follow-up: Run the continuity scenario once and report bounded phase state"
kind: fix
status: in-progress
type: proposal
track: general
date: 2026-12-13
follows: x-afa113fa S1
---

# x-455ba82e — x-afa113fa S1 follow-up: Run the continuity scenario once and report bounded phase state

## goal

Meet the criteria mai-code-2 found unmet in x-afa113fa S1:

- `bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass.: The full suite rerun failed in continuity with target detached/not-started, and a second rerun failed in the current-finals/hot-reload test with owned CDP target detached. The isolated hot-reload rerun also detached during navigation. This is a reproducible browser-target lifecycle blocker in the broader acceptance, despite the exact continuity targeted scenario passing 2/2.

## why

The review of x-afa113fa S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-afa113fa: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Run the continuity scenario once and report bounded phase state
- **Status**: pending
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass. — proven by apps/preview/tests/browser.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @d37b889

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass.
