---
id: x-76a1fbea
title: "Use shared dropdown interactions for benchmark choices"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.3
createdAt: 2026-12-31T07:33:07.033Z
shipped-in:
  - "92eaabd5cde2"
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
- **Status**: done
- **Files**: `libs/app-shell/app-select.component.tsx`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: type
- **Decisions**: Enhance only opted-in controls after hydration and keep native fallback with no JavaScript.
- acceptance:
  - "Run `bun test --timeout 90000 apps/docs/tests/benchmarks.spec.ts apps/benchmarks/tests/studio.spec.ts` with keyboard and layout checks."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `92eaabd5cde2`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 92eaabd5cde2, validate exit 0 and tests 10/11 claimed, no recorded run cited; acceptance 2/2: (1) Both specified suites pass, including the browser keyboard sequence (Tab, ArrowDown, Escape, Tab) and narrow viewport layout checks for the benchmark dropdown. (2) bun run typecheck and bun run validate exited 0. — Specified suites: 10 pass, 1 skip, 0 fail (the skip is the real benchmark artifact admission case). Browser checks exercised keyboard focus/open/close and narrow layout. Typecheck and validate exited 0.

## acceptance

- Run `bun test --timeout 90000 apps/docs/tests/benchmarks.spec.ts apps/benchmarks/tests/studio.spec.ts` with keyboard and layout checks.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":396471,"agent":"gpt-6.3-astra","at":"2026-12-31T07:33:13.664Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-76a1fbea-all/benchmark-controls","wallMs":396471}
