---
id: x-7ff8aeae
title: "Use the original language logos in installation and SDK controls at every size"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:17:47.244Z
---

# x-7ff8aeae — Use the original language logos in installation and SDK controls at every size

## goal

Use the same licensed multi-color language SVGs as Downloads in documentation, benchmark and SDK language controls, including dynamically rebuilt menus on subpaths.

## why

Language selectors lose logos as the SDK operation changes. Some installation tabs have no image, and monochrome assets disappear on dark surfaces.

## non-goals

- Do not recolor the CLI editor toolbar, flags or brand artwork.

## slices

- global_gate: none

### S1 — Use the original language logos in installation and SDK controls at every size
- **Status**: pending
- **Files**: `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/components/install-guides.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `libs/app-shell/_select.scss`, `libs/app-shell/dropdown.ui.ts`, `apps/preview/tests/dropdown.spec.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/tests/distribution.spec.ts`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/studio-view.component.spec.ts`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: type
- **Decisions**: Only allow local language SVG paths and keep true artwork colors on a neutral backing across themes. Test the live selected value and the menu after changing operations.
- acceptance:
  - "Run `bun test apps/preview/tests/dropdown.spec.ts apps/docs/tests/playground.spec.ts apps/docs/tests/distribution.spec.ts apps/docs/tests/site-shell.spec.ts`."
  - "Run `bun run typecheck` and `bun run validate`."

## acceptance

- Run `bun test apps/preview/tests/dropdown.spec.ts apps/docs/tests/playground.spec.ts apps/docs/tests/distribution.spec.ts apps/docs/tests/site-shell.spec.ts`.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-30T17:17:52.422Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-7ff8aeae-all/language-logo-controls"}
