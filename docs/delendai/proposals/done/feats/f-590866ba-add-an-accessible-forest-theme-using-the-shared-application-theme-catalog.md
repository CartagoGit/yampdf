---
id: f-590866ba
title: "Add an accessible Forest theme using the shared application theme catalog"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.26
createdAt: 2026-12-15T08:10:09.538Z
shipped-in:
  - "cc52e99a4f42ef046a796a044d4c7faf8f445717"
---

# f-590866ba — Add an accessible Forest theme using the shared application theme catalog

## goal

Offer a fourth YamPdf theme across dashboard, Docs, Preview, Benchmarks and Downloads using one set of theme identifiers, one shared selector and one Sass palette.

## why

The current brand, paper and neutral dark choices share Sass but the swatch enhancer repeats their identifier literals independently of the link and selector. A botanical palette offers a differentiated visual option while making the shared choice extensible.

## non-goals

- Replace the canonical brand theme or artwork.
- Introduce app-specific copies of the theme or preference component.
- Change persisted preference keys or SDK deep-link behavior.

## slices

- global_gate: none

### S1 — Register and verify Forest across shared preferences and rendered surfaces
- **Status**: done
- **Files**: `libs/capabilities/preview-link.model.ts`, `libs/app-shell/preferences.service.ts`, `libs/app-shell/preferences.component.tsx`, `libs/app-shell/dropdown.ui.ts`, `libs/app-shell/_theme.scss`, `libs/app-shell/tests/navigation.spec.ts`, `apps/docs/tests/site-shell.spec.ts`, `apps/docs/tests/shell-handoff.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/dropdown.spec.ts`
- **Gate**: none
- **Decisions**: Use Forest / Bosque, an evergreen dark surface with warm gold accents and quiet texture. Keep selection validation and swatches tied to the same admitted theme identifiers. Use the existing motion tokens, focus controls and reduced-motion behavior.
- acceptance:
  - "`bun test libs/app-shell/tests/navigation.spec.ts apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/dropdown.spec.ts --timeout 60000` proves Forest is accepted through the same validated theme list, has a swatch, and the canonical choices and invalid-ID fallback are preserved."
  - "`bun test apps/docs/tests/site-shell.spec.ts apps/docs/tests/shell-handoff.spec.ts --timeout 60000` verifies EN/ES labels, keyboard selection, persistence across dashboard, Docs, Benchmarks and Downloads, desktop/mobile layout, WCAG contrast of representative text and focus, and first-paint Forest in the resulting Preview. Typecheck and validate pass."
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @f56a901
- criterion-evidence: 2 fail apps/docs/tests/site-shell.spec.ts @f56a901
- ledger: {"activeMs":123132,"agent":"gpt-6-luna","at":"2026-12-15T08:16:23.132Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-590866ba-S1/shared-forest-theme","wallMs":123132}
- shipped-in: `8eb06ce8ed6c`
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @f56a901
- criterion-evidence: 2 fail apps/docs/tests/site-shell.spec.ts @f56a901
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @f56a901
- criterion-evidence: 2 fail apps/docs/tests/site-shell.spec.ts @f56a901
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @f56a901
- criterion-evidence: 2 fail apps/docs/tests/site-shell.spec.ts @f56a901
- review-log: approved by mai-code-2-flash — verified at cc52e99a4f42, validate exit 0 and tests 37/37 claimed, no recorded run cited; acceptance 2/2: (1) 35 pass, 0 fail; 2319 expect() calls; Forest is in PREVIEW_LINK_THEMES and is accepted by read/validation paths, swatches resolve through isAppTheme, canonical… (2) 2 pass, 0 fail; 112 expect() calls; EN/ES Forest/Bosque labels, real keyboard selection, 1440/390 layouts, persistence across dashboard/Docs/Benchmarks/Downloa… — Independent Mai Code 2 Flash review of exact merge cc52e99a4f42ef046a796a044d4c7faf8f445717 against first parent 3b71851ebd3ab527cb082c0725a4c27bb056504b; frozen Bun install and pinned Chrome fixture preparation succeeded; total 37 pass, 0 fail, 2431 expect() calls.

## acceptance

- `bun test libs/app-shell/tests/navigation.spec.ts apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/dropdown.spec.ts --timeout 60000` proves Forest is accepted through the same validated theme list, has a swatch, and the canonical choices and invalid-ID fallback are preserved.
- `bun test apps/docs/tests/site-shell.spec.ts apps/docs/tests/shell-handoff.spec.ts --timeout 60000` verifies EN/ES labels, keyboard selection, persistence across dashboard, Docs, Benchmarks and Downloads, desktop/mobile layout, WCAG contrast of representative text and focus, and first-paint Forest in the resulting Preview. Typecheck and validate pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T08:10:17.007Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-590866ba-all-G2/shared-forest-theme"}
