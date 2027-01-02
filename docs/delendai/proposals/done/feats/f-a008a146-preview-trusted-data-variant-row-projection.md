---
id: f-a008a146
title: "Preview trusted data variant row projection"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:38:56.936Z
shipped-in:
  - "de499c1ca83ddb7d6d76c2c40e3d1fb4e62777ba"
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
- **Status**: done
- **Files**: `new:apps/preview/src/client/data-variant-preview.ui.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `libs/native/product-path.helper.ts`, `libs/native/native.helper.ts`, `new:libs/native/repository-root.helper.ts`, `new:libs/native/repository-root.helper.spec.ts`, `new:apps/preview/tests/data-variant-preview.browser.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/docs/tests/studio-data-variant.spec.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_data.scss`, `apps/preview/tests/preview-command-timing.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test libs/native/repository-root.helper.spec.ts --bail` proves normal checkout, project-local worktree, and externally located worktree paths resolve to their own local and shared repository roots, while a packaged Preview without Git or a release registry stays within its local fallback."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` proves selected registry rows use only the statically imported registry projection, apply the result to draft and final render jobs, and reject unsupported runtimes."
  - "`bun test apps/preview/tests/design.spec.ts --bail` proves the accessible row selector, projected HTML preview, incompatibility warning, and trust/runtime explanation are present."
  - "`bun test apps/preview/tests/data-variant-preview.browser.spec.ts --bail` proves selected variant output reaches draft, print, and downloadable PDF output, while invalid JSON and changed callbacks disable projection without evaluating user code."
- shipped-in: `d04868f47ad1`
- ledger: {"activeMs":1023934,"agent":"gpt-6-luna","at":"2026-12-31T01:30:32.934Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-a008a146-S1/preview-trusted-data-variant-row-projection","wallMs":4709934}
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at de499c1ca83d, validate exit 0 and tests 85/85 claimed, no recorded run cited; acceptance 4/4: (1) Repository root test passed 7 cases for checkout worktree and packaged fallback paths (2) Editor test passed 44 cases proving static row projection draft final jobs and runtime rejection (3) Design test passed 24 cases proving accessible row UI projection warning and trust explanations (4) Browser test passed 10 cases with row output in draft PDF export and callback guards — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: Real pinned Chromium, Preview peer35-*.log and peer38-extra.log, typecheck and validate passed, documentation routes and WASM evidence peer27-app.log and peer27-wasm.log.

## acceptance

- `bun test libs/native/repository-root.helper.spec.ts --bail` proves normal checkout, project-local worktree, and externally located worktree paths resolve to their own local and shared repository roots, while a packaged Preview without Git or a release registry stays within its local fallback.
- `bun test apps/preview/tests/editor.spec.ts --bail` proves selected registry rows use only the statically imported registry projection, apply the result to draft and final render jobs, and reject unsupported runtimes.
- `bun test apps/preview/tests/design.spec.ts --bail` proves the accessible row selector, projected HTML preview, incompatibility warning, and trust/runtime explanation are present.
- `bun test apps/preview/tests/data-variant-preview.browser.spec.ts --bail` proves selected variant output reaches draft, print, and downloadable PDF output, while invalid JSON and changed callbacks disable projection without evaluating user code.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-30T23:39:02.737Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-a008a146-all-G2/work"}
