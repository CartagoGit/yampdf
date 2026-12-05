---
id: x-11fcc9bb
title: "Make the preview render visibly and stabilize its studio layout"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T13:58:08.852Z
last-transition-id: 9a394dfe-d28a-45a7-9af6-64c9e5eb17b5
last-correlation-id: 9a394dfe-d28a-45a7-9af6-64c9e5eb17b5
last-transition-from: in-progress
last-transition-at: 2026-12-05T14:18:09.488Z
---

# x-11fcc9bb — Make the preview render visibly and stabilize its studio layout

## goal

Turn the preview into a stable document studio: make successful PDF renders appear in the in-page viewer, classify errors correctly, reject empty input immediately, and align the header/footer/controls/panels and owner iconography into one coherent responsive visual system.

## why

The server and engine currently generate valid PDFs, but the browser preview throws at PDF.js teardown because it calls the removed PDFDocumentProxy.destroy API; the UI then mislabels every TypeError as a server failure. In parallel, the header still gives the logo too much vertical space, the examples selector changes width with content, the health pill competes with header controls, editor/result heights diverge, panel icons feel generic, the footer copy is awkward, and the portfolio link uses a generic globe instead of the owner's favicon mark.

## non-goals

- Do not change the Rust core, bindings, job contract, render fidelity, save semantics, or engine-management behavior.
- Do not add a frontend framework, remote font, CDN asset, telemetry, or live network dependency.
- Do not change profile URLs or add new profile destinations.
- Do not introduce hot module reload or a mandatory dev daemon; the preview remains explicitly launched with `bun run preview`.
- Do not copy the sibling project wholesale; only reuse the portfolio's compact favicon visual as an owner-profile mark.

## slices

- global_gate: e2e

### S1 — Repair the viewer and align the studio shell
- **Status**: review
- **Files**: `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/pdfview.ui.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/ui/footer.ui.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep vanilla TypeScript and the existing token theme system. Destroy PDF.js through `PDFDocumentLoadingTask.destroy()` rather than the removed document proxy method, and show viewer errors separately from connection failures. Use `bun run preview` in copy because it is the declared project command. Reject empty source before fetch for single/count modes while preserving repeat-data mode validation. Keep the logo inside the existing header height by using a larger mark with tighter vertical padding. Give examples a fixed desktop width, move engine health to the footer beside concise explicit-save copy, make workspace panels stretch equally, and use semantic code/eye heading icons. Reuse the portfolio favicon's compact C/circle/dot visual inline for the owner portfolio link, preserving offline-only operation and no external asset request.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and covers PDF.js cleanup, empty-input validation, launch-command copy, theme-aware footer/health composition, stable examples width, equal panel heights, owner favicon mark, and panel icon contracts."
  - "`bun run validate` exits 0 with repository conventions unchanged."
  - "A browser render of a valid sample displays at least one PDF canvas and the status reaches the rendered state without the server-down message."
  - "A browser render with empty HTML stops before fetch, returns an immediate localized validation state, and the server remains reachable."
  - "At 1440px the header logo fits with reduced vertical padding, the examples control remains a fixed width across long labels, editor and result panel heights differ by at most 2px, and the engine badge sits in the footer beside concise explicit-save copy."
  - "At 390px there is no horizontal overflow; profile icons, footer status, and all controls remain aligned and readable."
  - "The portfolio profile icon uses the recognizable portfolio favicon mark, while Docker and the other profile icons retain the same theme color and box sizing."
- review-state: in_review
- review-implementer: mai-code-2
- shipped-in: `26689ed2fdb3`

## acceptance

- `bun test tools/scripts/preview/preview.spec.ts tools/scripts/preview/design.spec.ts --bail` exits 0 and covers PDF.js cleanup, empty-input validation, launch-command copy, theme-aware footer/health composition, stable examples width, equal panel heights, owner favicon mark, and panel icon contracts.
- `bun run validate` exits 0 with repository conventions unchanged.
- A browser render of a valid sample displays at least one PDF canvas and the status reaches the rendered state without the server-down message.
- A browser render with empty HTML stops before fetch, returns an immediate localized validation state, and the server remains reachable.
- At 1440px the header logo fits with reduced vertical padding, the examples control remains a fixed width across long labels, editor and result panel heights differ by at most 2px, and the engine badge sits in the footer beside concise explicit-save copy.
- At 390px there is no horizontal overflow; profile icons, footer status, and all controls remain aligned and readable.
- The portfolio profile icon uses the recognizable portfolio favicon mark, while Docker and the other profile icons retain the same theme color and box sizing.
