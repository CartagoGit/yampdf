---
id: x-f6f382d0
title: "Show licensed SDK logos in Preview language selectors"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:36:16.615Z
shipped-in:
  - "e62244fe07f0ccf07f2a63a7d9d61523a69ed25d"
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
- **Status**: done
- **DependsOn**: [f-8068f2f0]
- **Files**: `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/operation-sdk-example.ui.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/dropdown.spec.ts`, `libs/app-shell/dropdown.ui.ts`, `libs/app-shell/_select.scss`, `releases/components.json`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Reuse licensed language SVGs with the local asset base and preserve unavailable SDK choices, native rendering, flags and editor marks.
- acceptance:
  - "Run `bun test apps/preview/tests/dropdown.spec.ts` with local SVG requests, language menu selection, disabled options and Pages paths."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `e62244fe07f0`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at e62244fe07f0, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) mai-dropdown Chromium receipt: 5 pass, 0 fail, including local SVG assets, menu selection, disabled options and Pages paths. (2) g14-types.log has typecheck exit 0; g14-gate.log reports validate: PASS. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: release-0.77.0/mai-dropdown.log, g14-types.log, g14-gate.log

## acceptance

- Run `bun test apps/preview/tests/dropdown.spec.ts` with local SVG requests, language menu selection, disabled options and Pages paths.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":549573,"agent":"gpt-6.3-astra","at":"2026-12-30T17:36:23.143Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-f6f382d0-all/sdk-icons","wallMs":549573}
