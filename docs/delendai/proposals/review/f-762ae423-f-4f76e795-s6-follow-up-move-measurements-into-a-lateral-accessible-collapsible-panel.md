---
id: f-762ae423
title: "f-4f76e795 S6 follow-up: Move measurements into a lateral accessible collapsible panel"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-14
follows: f-4f76e795 S6
---

# f-762ae423 — f-4f76e795 S6 follow-up: Move measurements into a lateral accessible collapsible panel

## goal

Meet the criteria deepseek-v4.1-flash found unmet in f-4f76e795 S6:

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves the evidence region shares grid/stacked space, never uses position:absolute, never intersects a PDF canvas and collapse returns the exact prior viewer width within 1 CSS pixel without moving page ownership elsewhere. The shared helper implementation is `libs/native/native.helper.ts`; its focused spec remains at `tools/scripts/rust/native.helper.spec.ts`. The declaration now names both current paths.

## why

The review of f-4f76e795 S6 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-4f76e795: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Move measurements into a lateral accessible collapsible panel
- **Status**: review
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/document-metrics.ui.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_viewer.scss`, `new:apps/preview/src/domain/image-evidence.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `libs/native/native.helper.ts`, `tools/scripts/rust/native.helper.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844. For every viewport, the expanded measurement rail has computed position static, relative, or sticky (never absolute or fixed), shares grid/stacked space, does not overlap a PDF canvas, remains reachable and keyboard operable, and collapse restores the prior viewer width within 1 CSS pixel without moving page ownership. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/browser.spec.ts, tools/scripts/rust/native.helper.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @4863a40
- ledger: {"activeMs":905115,"agent":"gpt-6-luna","at":"2026-12-14T18:25:29.115Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-762ae423-S1/measurements-panel-followup","wallMs":905115}
- shipped-in: `42519621ea65`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @4863a40

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves the evidence region shares grid/stacked space, never uses position:absolute, never intersects a PDF canvas and collapse returns the exact prior viewer width within 1 CSS pixel without moving page ownership elsewhere.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844. For every viewport, the expanded measurement rail has computed position static, relative, or sticky (never absolute or fixed), shares grid/stacked space, does not overlap a PDF canvas, remains reachable and keyboard operable, and collapse restores the prior viewer width within 1 CSS pixel without moving page ownership. — proven by apps/preview/tests/design.spec.ts, apps/preview/tests/browser.spec.ts, tools/scripts/rust/native.helper.spec.ts
