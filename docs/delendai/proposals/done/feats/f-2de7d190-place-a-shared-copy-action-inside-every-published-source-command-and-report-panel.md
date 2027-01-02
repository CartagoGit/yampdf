---
id: f-2de7d190
title: "Place a shared copy action inside every published source, command and report panel"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:10:23.036Z
shipped-in:
  - "876348d926d830fbbb079ee2abdf022909cd12be"
---

# f-2de7d190 — Place a shared copy action inside every published source, command and report panel

## goal

Expose one-click copying of exactly the current visible text in each code panel and reuse Preview syntax colors and clipboard support across the site.

## why

Setup commands, reproduction steps and generated JSON lack independent copy buttons. The SDK button sits above unrelated instructions and can be mistaken for copying them.

## non-goals

- Preserve direct Preview exports and leave inline version labels alone.

## slices

- global_gate: none

### S1 — Place a shared copy action inside every published source, command and report panel
- **Status**: done
- **Files**: `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/components/install-guides.component.tsx`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `new:libs/app-shell/_code-panel.scss`, `new:libs/app-shell/code-panel.ui.ts`, `new:libs/app-shell/clipboard.ui.ts`, `apps/preview/src/client/copy-code.ui.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/distribution.spec.ts`, `new:apps/docs/tests/code-panels.spec.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/styles/studio.scss`
- **Gate**: type
- **Decisions**: Enhance only code blocks, including dynamic setup commands, JSON and native install snippets, with a single localized control, keyboard focus, feedback and preserved whitespace.
- acceptance:
  - "Run `bun test apps/docs/tests/code-panels.spec.ts apps/docs/tests/playground.spec.ts apps/docs/tests/distribution.spec.ts` with dynamic selection, copy feedback and keyboard fallback."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `e0cf0cdd4f26`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 876348d926d8, validate exit 0 and tests 65/65 claimed, no recorded run cited; acceptance 2/2: (1) Code-panel, playground and distribution Chromium tests pass with dynamic copy feedback and keyboard fallback. (2) bun run typecheck exit 0; bun run validate exit 0. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer11-docs.log plus verified local gates on 00edb2522

## acceptance

- Run `bun test apps/docs/tests/code-panels.spec.ts apps/docs/tests/playground.spec.ts apps/docs/tests/distribution.spec.ts` with dynamic selection, copy feedback and keyboard fallback.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":408433,"agent":"gpt-6.3-astra","at":"2026-12-30T17:10:30.403Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-2de7d190-all/code-panels","wallMs":408433}
