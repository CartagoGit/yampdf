---
id: x-9f7bd61f
title: "Show reset registry counters in download totals"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:09:42.391Z
shipped-in:
  - "3afb493957edaf9cbf8b6c2001bdf670f49ec59a"
---

# x-9f7bd61f — Show reset registry counters in download totals

## goal

Retain the provider-reported cumulative value and label its reset in the Downloads summary.

## why

The package activity table reports counter resets while the registry totals summary omits them.

## non-goals

- No source aggregation, derived deltas, or export changes.

## slices

- global_gate: none

### S1 — Keep reset counts visible in the localized registry summary
- **Status**: done
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` with package and version counter-reset summaries in English and Spanish."
- shipped-in: `3afb493957ed`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 3afb493957ed, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 1/1: (1) Downloads suite passed for both languages, including reset package and version summaries. Reran from regular checkout with managed Chromium after an isolated r… — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on 57664d890. Retained local test results. No public mutation.

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` with package and version counter-reset summaries in English and Spanish.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-30T17:09:47.958Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9f7bd61f-all/work"}
