---
id: r-cce65baa
title: "r-29021364 S2 follow-up: Extract services and componentize the Preact shell with BEM Sass"
kind: refactor
status: review
type: proposal
track: preview
date: 2026-12-10
follows: r-29021364 S2
---

# r-cce65baa — r-29021364 S2 follow-up: Extract services and componentize the Preact shell with BEM Sass

## goal

Meet the criteria claude-haiku-4.5 found unmet in r-29021364 S2:

- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint without a second byte digest.: PreviewCommandService computes crypto.subtle.digest in pdfSha256 for bootstrap and final verification; remove the duplicate digest while retaining samePdfBytes and publication identity checks.

## why

The review of r-29021364 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening r-29021364: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Extract services and componentize the Preact shell with BEM Sass
- **Status**: pending
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/client/operation-workspace.ui.ts`, `new:apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/application/preview-command.service.ts`, `new:apps/preview/src/features/templates/template-feature.service.ts`, `new:apps/preview/src/features/data/data-feature.service.ts`, `new:apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `new:apps/preview/src/client/components/app-shell.component.tsx`, `new:apps/preview/src/client/styles/components/_app-shell.scss`, `new:apps/preview/src/client/styles/components/_editor.scss`, `new:apps/preview/src/client/styles/components/_templates.scss`, `new:apps/preview/src/client/styles/components/_data.scss`, `new:apps/preview/src/client/styles/components/_summary.scss`, `new:apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint without a second byte digest. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/design.spec.ts, apps/preview/tests/capabilities.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @a7bc782
- ledger: {"activeMs":124979,"agent":"claude-haiku-4.5","at":"2026-12-10T19:45:42.979Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/claude-haiku-4.5/r-cce65baa-S1/remove-duplicate-pdf-digest","wallMs":124979}
- shipped-in: `4058c07cf4e8`

## acceptance

- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves repeat/projection commands reuse the committed document/publication fingerprint without a second byte digest.
