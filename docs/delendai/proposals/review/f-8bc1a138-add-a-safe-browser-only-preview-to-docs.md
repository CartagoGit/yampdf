---
id: f-8bc1a138
title: "Add a safe browser-only Preview to Docs"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:33:25.361Z
---

# f-8bc1a138 — Add a safe browser-only Preview to Docs

## goal

Reuse an existing Preview template and Docs playground controls to offer an interactive, static HTML/CSS browser preview in Pages without localhost calls, script execution, navigation, forms, or network access.

## why

The Docs playground currently shows generated SDK source and saved outputs, then hands real rendering to the local Preview app. A browser-only preview makes template editing interactive on Pages while the local Preview remains the route for actual PDF generation.

## non-goals

- Do not claim browser HTML rendering produces a YamPdf PDF or replaces the full local Preview app.
- Do not run arbitrary JavaScript or projection code, access localhost, submit forms, navigate links, or make network requests from the preview frame.
- Do not modify global shell/footer/version files or the Docs build script.

## slices

- global_gate: none

### S1 — Add localized, sandboxed HTML/CSS preview in the Docs playground
- **Status**: review
- **Files**: `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/client/site-controls.ui.ts`, `new:apps/docs/src/components/browser-preview-copy.constant.ts`, `apps/docs/src/styles/_dashboard.scss`, `apps/docs/tests/playground.spec.ts`, `new:apps/preview/src/browser/browser-preview.ui.ts`, `new:apps/preview/src/browser/browser-preview.model.ts`, `new:apps/preview/src/browser/_browser-preview.scss`, `new:apps/preview/tests/browser-preview.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing Preview resume template as read-only initial HTML/CSS sample data; do not execute its projection code.
Render only a sanitized allowlist of static HTML in an opaque sandboxed iframe with restrictive CSP; strip links, forms, scripts and resource-bearing elements/attributes.
Keep verified SDK examples, saved PDF outputs and the existing explicit local Preview handoff. State that the browser-only panel previews static HTML/CSS and does not generate PDFs.
Localize all new visible labels in English, Spanish, French and Portuguese using a page-local copy module.
- acceptance:
  - "`bun test apps/preview/tests/browser-preview.spec.ts apps/docs/tests/playground.spec.ts` verifies safe edit/update, all four locales, script/network/navigation/form restrictions, user-initiated print, and preservation of SDK/PDF/local handoff behavior."
  - "`bun run validate` passes the Docs structure, browser bundle, styling and workflow validation gates."
- shipped-in: `e58367ab035e`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test apps/preview/tests/browser-preview.spec.ts apps/docs/tests/playground.spec.ts` verifies safe edit/update, all four locales, script/network/navigation/form restrictions, user-initiated print, and preservation of SDK/PDF/local handoff behavior.
- `bun run validate` passes the Docs structure, browser bundle, styling and workflow validation gates.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":345458,"agent":"gpt-6-luna","at":"2026-12-29T22:33:39.542Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/f-8bc1a138-all-G2/docs-browser-preview","wallMs":987458}
