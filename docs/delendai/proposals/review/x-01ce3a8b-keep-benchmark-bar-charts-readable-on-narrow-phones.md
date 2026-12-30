---
id: x-01ce3a8b
title: "Keep benchmark bar charts readable on narrow phones"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T03:13:50.468Z
---

# x-01ce3a8b — Keep benchmark bar charts readable on narrow phones

## goal

Use one shared responsive style for the per-run chart and the multi-library speed comparison.

## why

A later duplicate chart block overrides the phone grid with desktop minimum widths, leaving insufficient space at 320 CSS pixels and inconsistent bar presentation.

## non-goals

- Do not change measured samples, chart semantics or the active release candidate.

## slices

- global_gate: none

### S1 — Consolidate chart layout and assert browser geometry at narrow widths
- **Status**: review
- **Files**: `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: type
- **Decisions**: Reuse nested BEM selectors and theme tokens. Exercise real measurements at 320 px alongside existing phone and desktop cases.
- acceptance:
  - "Run `bun test apps/docs/tests/benchmarks.spec.ts` with a verified comparison artifact and a pinned browser."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `e4d06e02525f`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/benchmarks.spec.ts` with a verified comparison artifact and a pinned browser.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":726000,"agent":"gpt-6.3-astra","at":"2026-12-30T03:13:56.368Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-01ce3a8b-all/responsive-comparison-bars","wallMs":726000}
