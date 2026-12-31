---
id: x-76a1fbea
title: "Use shared dropdown interactions for benchmark choices"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:33:07.033Z
---

# x-76a1fbea — Use shared dropdown interactions for benchmark choices

## goal

Keep the benchmark language, task, metric and visual page menus consistent with Preview and the SDK gallery.

## why

An invisible native select covers a separate label in the studio, opening a platform menu with different styles and motion.

## non-goals

- Keep the evidence model and comparison semantics unchanged.

## slices

- global_gate: none

### S1 — Synchronize shared dropdowns with Preact selection state
- **Status**: review
- **Files**: `libs/app-shell/app-select.component.tsx`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: type
- **Decisions**: Enhance only opted-in controls after hydration and keep native fallback with no JavaScript.
- acceptance:
  - "Run `bun test --timeout 90000 apps/docs/tests/benchmarks.spec.ts apps/benchmarks/tests/studio.spec.ts` with keyboard and layout checks."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `92eaabd5cde2`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test --timeout 90000 apps/docs/tests/benchmarks.spec.ts apps/benchmarks/tests/studio.spec.ts` with keyboard and layout checks.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":396471,"agent":"gpt-6.3-astra","at":"2026-12-31T07:33:13.664Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-76a1fbea-all/benchmark-controls","wallMs":396471}
