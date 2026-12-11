---
id: x-62581bec
title: "Keep keyboard focus on the PDF being reordered in Preview"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T11:28:53.927Z
---

# x-62581bec — Keep keyboard focus on the PDF being reordered in Preview

## goal

Moving a PDF in the merge dialog keeps focus on its controls, including when a move reaches either end of the list.

## why

A real 390-pixel browser interaction moved the PDF as requested, but the now-disabled move button lost focus to the page body. The next keyboard action was no longer tied to the same entry.

## non-goals

- Keep the existing merge order, SDK export and local file selection contracts.
- Do not add another reorder interaction, change file limits, or make a separate drag interface.

## slices

- global_gate: none

### S1 — Preserve the active reorder control or move focus to its enabled partner
- **Status**: pending
- **Files**: `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'merge dialog orders PDF inputs' --timeout 60000` moves a focused row, retains the expected enabled control in that row at the new position and verifies exact ordered output and code export."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/browser.spec.ts @3f577b7
- ledger: {"activeMs":43615,"agent":"gpt-6.2-sol","at":"2026-12-11T12:05:59.615Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-62581bec-S1/keep-focus-on-reordered-merge-row","wallMs":43615}
- shipped-in: `507c7afb7210`

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'merge dialog orders PDF inputs' --timeout 60000` moves a focused row, retains the expected enabled control in that row at the new position and verifies exact ordered output and code export.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T11:28:57.368Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-62581bec-all-G3/scope-merge-row-keyboard-focus"}
