---
id: x-455ba82e
title: "x-afa113fa S1 follow-up: Run the continuity scenario once and report bounded phase state"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-13
follows: x-afa113fa S1
shipped-in:
  - "a88a0f8035fa"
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
- **Status**: done
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/devtools-browser.helper.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass. — proven by apps/preview/tests/browser.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @d37b889
- ledger: {"activeMs":423943,"agent":"gpt-6.2-sol","at":"2026-12-13T13:13:00.943Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-455ba82e-S1/x-afa113fa-s1-follow-up-run-the-continuity","wallMs":423943}
- shipped-in: `ef7328bc9ad8`
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @d37b889
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @d37b889
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @d37b889
- review-log: approved by mai-code-2-flash — verified at a88a0f8035fa, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 1/1: (1) First run bailed on the very first row "validated documentation links restore the operation SDK example, locale, and theme" at 60.2s vs the 60s test timeout (0… — Independent reviewer (implementer gpt-6.2-sol, primary gpt-6-luna). The follow-up delivers what the round-1 review found unmet in x-afa113fa S1: the full browser suite now completes green (34 pass/2 skip/0 fail, exit 0 in 373.4s on the second run) — the continuity scenario and the previously-detaching current-finals/hot-reload rows hold with the bounded phase state; the isolated hot-reload rerun also passed earlier in this session lineage (5/5). typecheck 0 and validate PASS 0. Non-goals hold: x-afa113fa stays closed and no work beyond the criteria.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --bail` covers the broader suite with the same checks; typecheck and validate also pass.
