---
id: c-975913a4
title: "Verify the combined Preview and native geometry fixes after promotion 110"
kind: chore
status: review
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:00:25.424Z
---

# c-975913a4 — Verify the combined Preview and native geometry fixes after promotion 110

## goal

Integrate the isolated viewer, template and print geometry fixes together after the protected release and preserve measured regression evidence.

## why

Five clean isolated units were held during certification. They share the same render path. A combined browser check should confirm that pagination and fit still agree and large downloads remain correct.

## non-goals

- No changes to released archives or the frozen public SDK qualification target.

## slices

- global_gate: none

### S1 — Exercise the combined Preview fixes with the native renderer
- **Status**: review
- **Files**: `new:docs/delendai/evidence/preview-integration-059.md`
- **Gate**: type
- **Decisions**: Preserve source ancestry of x-9c45969b, x-6056c370, x-651c5045, x-4089d40a and x-090387dc. Record the actual platform, pagination, canvas bounds, download identity and test limitations.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts` with the browser and verify continuous scroll, complete fit and the large file-backed example."
  - "Run `bun run validate`, geometry and template regression checks and confirm `git diff --check` passes."
- shipped-in: `c9e543c5134a`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts` with the browser and verify continuous scroll, complete fit and the large file-backed example.
- Run `bun run validate`, geometry and template regression checks and confirm `git diff --check` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":2545342,"agent":"gpt-6.3-astra","at":"2026-12-29T16:00:42.658Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-975913a4-all/preview-release-regressions","wallMs":8669000}
