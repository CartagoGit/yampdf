---
id: f-590866ba
title: "Add an accessible Forest theme using the shared application theme catalog"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.26
createdAt: 2026-12-15T08:10:09.538Z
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
- **Status**: review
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
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass libs/app-shell/tests/navigation.spec.ts @f56a901
- criterion-evidence: 2 fail apps/docs/tests/site-shell.spec.ts @f56a901

## acceptance

- `bun test libs/app-shell/tests/navigation.spec.ts apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/dropdown.spec.ts --timeout 60000` proves Forest is accepted through the same validated theme list, has a swatch, and the canonical choices and invalid-ID fallback are preserved.
- `bun test apps/docs/tests/site-shell.spec.ts apps/docs/tests/shell-handoff.spec.ts --timeout 60000` verifies EN/ES labels, keyboard selection, persistence across dashboard, Docs, Benchmarks and Downloads, desktop/mobile layout, WCAG contrast of representative text and focus, and first-paint Forest in the resulting Preview. Typecheck and validate pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T08:10:17.007Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-590866ba-all-G2/shared-forest-theme"}
