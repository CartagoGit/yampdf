---
id: f-a008a146
title: "Preview trusted data variant row projection"
kind: feat
status: ready
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:38:56.936Z
---

# f-a008a146 — Preview trusted data variant row projection

## goal

Make built-in Pages data variants usable in Preview by selecting and editing one row, showing its trusted projected HTML, and applying that row to the draft and final output without executing or transmitting user-authored code.

## why

The Data workspace exposes JSON and callback editors but does not let users inspect one registry variant row through its predeclared projection or use that result directly in the draft. The built-in variant registry is already compiled into Preview and can provide a safe browser-local projection path.

## non-goals

- Do not run user-authored projection source in this feature.
- Do not transmit document HTML or user data to a remote service.
- Do not alter versions, publish packages, or change SDK/CLI execution of custom callbacks.
- Do not modify static-studio.service.ts unless no viable controller path exists.

## slices

- global_gate: none

### S1 — Project and preview a selected trusted registry row
- **Status**: pending
- **Files**: `new:apps/preview/src/client/data-variant-preview.ui.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `new:libs/native/repository-root.helper.ts`, `new:libs/native/repository-root.helper.spec.ts`, `new:apps/preview/tests/data-variant-preview.browser.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` proves that selecting a registry variant row with edited JSON uses only the statically imported registry projection and applies the resulting HTML to the local draft and final render job."
  - "`bun test apps/preview/tests/design.spec.ts --bail` proves the row selector, projected HTML preview, incompatibility warning, and trust/runtime explanation are accessible and present in the Data workspace."
  - "`bun test apps/preview/tests/data-variant-preview.browser.spec.ts --bail` runs a pinned Chromium scenario proving a registry row projection appears in draft, print, and export output; invalid JSON, changed/custom callback, and incompatible runtime disable projection without evaluating user code or sending the document."

## acceptance

- `bun test apps/preview/tests/editor.spec.ts --bail` proves that selecting a registry variant row with edited JSON uses only the statically imported registry projection and applies the resulting HTML to the local draft and final render job.
- `bun test apps/preview/tests/design.spec.ts --bail` proves the row selector, projected HTML preview, incompatibility warning, and trust/runtime explanation are accessible and present in the Data workspace.
- `bun test apps/preview/tests/data-variant-preview.browser.spec.ts --bail` runs a pinned Chromium scenario proving a registry row projection appears in draft, print, and export output; invalid JSON, changed/custom callback, and incompatible runtime disable projection without evaluating user code or sending the document.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-30T23:39:02.737Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-a008a146-all-G2/work"}
