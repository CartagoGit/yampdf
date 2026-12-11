---
id: f-d840cad6
title: "Add one-click exact code copying to Preview source panels"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:03:45.544Z
---

# f-d840cad6 — Add one-click exact code copying to Preview source panels

## goal

Provide one consistent, accessible copy action for every visible Preview source code panel, copying the exact unhighlighted source shown by that panel.

## why

Preview currently exposes multiple HTML, stylesheet, data JSON, projection and SDK source panels with uneven or absent copy behavior. A shared control and clipboard path will make source reuse predictable and will report success or failure to keyboard and assistive-technology users.

## non-goals

- Do not change source generation, templates, PDF output, editor semantics, or public SDKs.
- Do not copy hidden panels or synthesize code that is not currently displayed.
- Do not add browser permissions, remote services, or a clipboard dependency.

## slices

- global_gate: none

### S1 — Add shared copy controls to Preview source panels
- **Status**: pending
- **Files**: `new:apps/preview/src/client/copy-code.ui.ts`, `new:apps/preview/src/client/components/copy-code-control.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_buttons.scss`, `apps/preview/src/client/styles/components/_data.scss`, `apps/preview/src/client/styles/components/_dialogs.scss`, `apps/preview/src/features/data/data-feature.service.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/application/preview-command.service.ts`
- **Gate**: e2e
- **Decisions**: Use one reusable client helper/component for localized accessible copy controls and feedback. Copy raw input values or source-set contents, never syntax-highlighted markup or an approximation. Cover HTML and styles; data JSON and projection including the data modal; read-only template HTML/CSS/JSON/projection; preset data example; and the exact selected raw SDK file in Summary. Use the existing clipboard API with a safe fallback, expose localized success/failure in a polite live region, and style with existing Sass tokens and nested BEM selectors. Keep current editing, file selection and download behavior.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves each editable/modal/preset source panel copies the exact current source string."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves read-only template source and the selected raw Summary SDK file copy exactly, with localized success/failure feedback in English and Spanish."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves copy controls are keyboard reachable, announced with accessible names/status, and do not overflow at desktop and mobile sizes."
  - "`bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @3f9cd6d
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @3f9cd6d
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @3f9cd6d
- ledger: {"activeMs":671787,"agent":"gpt-6.2-sol","at":"2026-12-11T00:53:33.787Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-d840cad6-S1/preview-code-copy","wallMs":671787}
- shipped-in: `c9d7f34f6b2a`

## acceptance

- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves each editable/modal/preset source panel copies the exact current source string.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves read-only template source and the selected raw Summary SDK file copy exactly, with localized success/failure feedback in English and Spanish.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves copy controls are keyboard reachable, announced with accessible names/status, and do not overflow at desktop and mobile sizes.
- `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-10T23:03:48.034Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-d840cad6-all/work"}
