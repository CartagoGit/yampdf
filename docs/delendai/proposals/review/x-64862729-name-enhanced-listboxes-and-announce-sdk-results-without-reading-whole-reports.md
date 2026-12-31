---
id: x-64862729
title: "Name enhanced listboxes and announce SDK results without reading whole reports"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.2
createdAt: 2026-12-31T07:24:51.082Z
---

# x-64862729 — Name enhanced listboxes and announce SDK results without reading whole reports

## goal

Expose the native field name on both controls and limit live updates to the selected example and language.

## why

The menu has no programmatic name and a changed inspection result sends the entire JSON report into a live region.

## non-goals

- Preserve native keyboard interaction and report contents.

## slices

- global_gate: none

### S1 — Synchronize accessible names and report a concise selection status
- **Status**: review
- **DependsOn**: [f-e36e2112]
- **Files**: `libs/app-shell/dropdown.ui.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Derive the announcement from the localized selected options. Keep report controls outside live regions.
- acceptance:
  - "Run `bun test --timeout 90000 apps/docs/tests/playground.spec.ts` with keyboard navigation and a localized status assertion."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `af9f49ac0035`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test --timeout 90000 apps/docs/tests/playground.spec.ts` with keyboard navigation and a localized status assertion.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":169572,"agent":"gpt-6.3-astra","at":"2026-12-31T07:24:58.585Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-64862729-all/gallery-access","wallMs":169572}
