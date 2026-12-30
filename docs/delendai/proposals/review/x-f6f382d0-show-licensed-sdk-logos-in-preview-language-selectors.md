---
id: x-f6f382d0
title: "Show licensed SDK logos in Preview language selectors"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:36:16.615Z
---

# x-f6f382d0 — Show licensed SDK logos in Preview language selectors

## goal

Use the same language identity for SDK examples, execution, projection and export in Preview and Pages.

## why

Some SDK choices use obsolete monochrome icons, and the execution and operation example selectors omit icons entirely.

## non-goals

- Preserve direct Preview exports and leave inline version labels alone.

## slices

- global_gate: none

### S1 — Show licensed SDK logos in Preview language selectors
- **Status**: review
- **DependsOn**: [f-8068f2f0]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/operation-sdk-example.ui.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/dropdown.spec.ts`, `libs/app-shell/dropdown.ui.ts`, `libs/app-shell/_select.scss`, `releases/components.json`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Reuse licensed language SVGs with the local asset base and preserve unavailable SDK choices, native rendering, flags and editor marks.
- acceptance:
  - "Run `bun test apps/preview/tests/dropdown.spec.ts` with local SVG requests, language menu selection, disabled options and Pages paths."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `e62244fe07f0`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/dropdown.spec.ts` with local SVG requests, language menu selection, disabled options and Pages paths.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":549573,"agent":"gpt-6.3-astra","at":"2026-12-30T17:36:23.143Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f6f382d0-all/sdk-icons","wallMs":549573}
