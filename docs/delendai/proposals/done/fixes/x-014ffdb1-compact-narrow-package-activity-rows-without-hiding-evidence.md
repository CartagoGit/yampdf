---
id: x-014ffdb1
title: "Compact narrow package activity rows without hiding evidence"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T05:07:26.939Z
shipped-in:
  - "853ec9bcbe1f4b4285bce3336404ded87e6a545c"
---

# x-014ffdb1 — Compact narrow package activity rows without hiding evidence

## goal

Show period and count side by side on narrow devices and give opened evidence the full row.

## why

At 390 pixels each daily count consumes 363 vertical pixels in the public Downloads table.

## non-goals

- No change to metrics, registry coverage, or exported data.

## slices

- global_gate: none

### S1 — Pair activity fields in the narrow table
- **Status**: done
- **Files**: `apps/downloads/src/styles/downloads.scss`, `apps/docs/tests/downloads.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`
- **Gate**: type
- **Decisions**: Keep native headers, row order and accessible disclosure controls.
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` at desktop and mobile sizes with source evidence expanded."
- shipped-in: `853ec9bcbe1f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 853ec9bcbe1f, validate exit 0 and tests 17/17 claimed, no recorded run cited; acceptance 1/1: (1) g13 Chromium downloads acceptance passed at desktop/mobile with source evidence: period/count aligned, row semantics present, expanded evidence; 17 pass/0 fail. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: release-0.77.0/g13-tests.log

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` at desktop and mobile sizes with source evidence expanded.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":615764,"agent":"gpt-6.3-astra","at":"2026-12-30T05:07:32.158Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-014ffdb1-all/compact-downloads","wallMs":615764}
