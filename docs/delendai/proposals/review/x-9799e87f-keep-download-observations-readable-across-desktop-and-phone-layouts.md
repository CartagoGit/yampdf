---
id: x-9799e87f
title: "Keep download observations readable across desktop and phone layouts"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T03:51:41.871Z
---

# x-9799e87f — Keep download observations readable across desktop and phone layouts

## goal

Make counts, time ranges, source evidence and package names easy to scan in both download tables.

## why

Six fixed columns and repeated evidence labels compete for space. Document width alone does not detect clipped cells or broken numbers.

## non-goals

- Do not change observations or combine counts from incomparable periods.

## slices

- global_gate: none

### S1 — Improve observation hierarchy and check geometry in Chromium
- **Status**: review
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Use existing theme tokens, nested BEM and native accessible table semantics. Preserve all sources and metadata.
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` with pinned Chromium and check narrow and wide layouts."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `601b8da33d50`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` with pinned Chromium and check narrow and wide layouts.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":242069,"agent":"gpt-6.3-astra","at":"2026-12-30T03:51:49.084Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9799e87f-all/download-table-layout","wallMs":242069}
