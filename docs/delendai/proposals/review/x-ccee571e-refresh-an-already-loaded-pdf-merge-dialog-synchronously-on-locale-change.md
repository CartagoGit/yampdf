---
id: x-ccee571e
title: "Refresh an already loaded PDF merge dialog synchronously on locale change"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:43:57.036Z
---

# x-ccee571e — Refresh an already loaded PDF merge dialog synchronously on locale change

## goal

Load the merge control once on the CLI, render immediately on later locale changes and preserve the current merge selection and static Pages bundle separation.

## why

Preview CI showed a stale English merge trigger and Copied feedback immediately after a Spanish locale change because the lazy import was repeated on each update.

## non-goals

- Do not eagerly load the dialog in hosted Preview or extend browser waits.

## slices

- global_gate: none

### S1 — Keep the lazy PDF merge renderer once initialized and test immediate translated use
- **Status**: review
- **DependsOn**: [x-971e4393, f-7122d0dc]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: Check the localized trigger and action synchronously, run real browser tests for merge and stacked navigation and assert no loading controls return.
- acceptance:
  - "Run `bun test apps/preview/tests/design.spec.ts apps/preview/tests/browser.spec.ts -t 'stacked panel shortcuts|merge dialog orders PDF'` with no delay before copying."
  - "Run `bun run validate` and verify the static Preview keeps the merge chunk unloaded."
- shipped-in: `dba786a50717`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/design.spec.ts apps/preview/tests/browser.spec.ts -t 'stacked panel shortcuts|merge dialog orders PDF'` with no delay before copying.
- Run `bun run validate` and verify the static Preview keeps the merge chunk unloaded.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":140374,"agent":"gpt-6.3-astra","at":"2026-12-30T22:44:02.816Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-ccee571e-all/merge-locale","wallMs":140374}
