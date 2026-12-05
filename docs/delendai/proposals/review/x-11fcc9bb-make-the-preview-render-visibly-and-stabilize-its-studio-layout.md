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
last-transition-id: 9da0ddaa-19c4-4a43-8f50-5f24f748a577
last-correlation-id: 9da0ddaa-19c4-4a43-8f50-5f24f748a577
last-transition-from: in-progress
last-transition-at: 2026-12-05T17:27:51.276Z
shipped-in:
  - "cafcd1519be03137c806631cfef4ee02c0cc6975"
  - "c97311513d14c24b00ed67c2840dd75e514d3ad1"
---

# x-11fcc9bb — Make the preview render visibly and stabilize its studio layout

## goal

Turn the preview into a stable local document studio: show real draft and final PDFs, contain the desktop viewport with internal scrolling, present multi-page output as pages with fit controls, expose portable code-backed templates and stylesheet languages, and align the shell and exact owner branding into one coherent responsive system.

## why

The server and engine currently generate valid PDFs, but the browser preview throws at PDF.js teardown because it calls the removed PDFDocumentProxy.destroy API; the UI then mislabels every TypeError as a server failure. In parallel, the header still gives the logo too much vertical space, the examples selector changes width with content, the health pill competes with header controls, editor/result heights diverge, panel icons feel generic, the footer copy is awkward, and the portfolio link uses a generic globe instead of the owner's favicon mark.

## non-goals

- Do not change the Rust core, bindings, public job contract, render fidelity, save semantics, or engine-management behavior; Less is preview-local and resolves to CSS before transport.
- Do not add a frontend framework, remote font, CDN asset, telemetry, mandatory daemon, or runtime download.
- Do not change profile URLs or add new profile destinations.
- Keep the preview explicitly launched with `bun run preview`; browser-only state remains local and final PDFs persist only after an explicit action.
- Keep the colored and monochrome owner-logo assets local; use the supplied exact Cartago geometry and derive color through `currentColor` only in the monochrome variant.

## slices

- global_gate: e2e

### S1 — Repair the viewer and align the studio shell
- **Status**: done
- **Files**: `package.json`, `assets/branding/cartago.svg`, `assets/branding/cartago-current.svg`, `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/pdfview.ui.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/ui/footer.ui.ts`, `tools/scripts/preview/ui/examples.ui.ts`, `tools/scripts/preview/ui/format.ui.ts`, `tools/scripts/preview/ui/highlight.ui.ts`, `new:tools/scripts/preview/ui/sdk-examples.ui.ts`, `new:tools/scripts/preview/ui/repeat-presets.ui.ts`, `new:tools/scripts/preview/ui/page-size.ui.ts`, `new:tools/scripts/preview/ui/style-compiler.ui.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`, `tools/scripts/preview/editor.spec.ts`, `tools/scripts/preview/repeat.spec.ts`, `tools/scripts/preview/reader.spec.ts`, `tools/scripts/preview/preview.script.ts`
- **Gate**: e2e
- **Decisions**: Keep vanilla TypeScript and the neutral PDF contract. Add a 1s-debounced /api/preview draft route that never replaces the explicit /api/render session, and keep all draft/final status in the global header while errors/actions remain local. Contain header/main/footer within desktop `100dvh`; tablet/mobile may flow vertically, while editor and viewer overflow internally. Render numbered page sheets with fit-width, per-page-height, all-pages-height, reset, zoom, fullscreen, open and final-save controls. Convert Repeat into animated Options with off/count/data modes, custom physical sizes, data/callback presets and syntax-highlighted SDK examples. Put the template action beside Examples; the modal shows saved code, updates personal templates in place, and imports/exports a versioned JSON archive through local-only endpoints. Expose CSS, SCSS, Sass and Less: CSS/SCSS/Sass use the existing contract; Less compiles locally to CSS and rejects remote imports. Use the exact supplied Cartago logo geometry in separate colored and tight borderless `currentColor` assets, retaining both semicircles.
- acceptance:
  - "`bun test tools/scripts/preview/*.spec.ts --bail` exits 0 and covers viewer cleanup, draft/final isolation, repeat/data presets, SDK highlighting, template archives, Less/CSS/SCSS/Sass handling, responsive shell contracts, fit scales, and exact Cartago assets."
  - "`bun run validate` exits 0 with repository conventions unchanged."
  - "A valid live draft displays a PDF canvas without enabling final Save/Open/Download; explicit Generate creates the final session and enables every export beside the PDF viewer."
  - "At 1440px, 1366×768, 1280×720, 1024×768 and 980×720, header/main/footer fit the viewport, editor and result differ by at most 2px, and overflow is internal to editor/viewer."
  - "At 900px and 390px the studio flows vertically with no horizontal overflow and the controls/template modal remain readable."
  - "Three copies render as exactly three numbered pages; fit all pages makes viewer `scrollHeight <= clientHeight`, and per-page height does not enlarge the result panel."
  - "Typing waits 1s before one /api/preview request; stale compilations cannot replace a newer edit, and only the header says waiting/updating/applied."
  - "Less compiles locally to CSS; SCSS and Sass render through the existing core; exported SDK samples retain the resolved stylesheet type and remote Less imports are rejected."
  - "A personal template can be saved/renamed with HTML and stylesheet code, exported as an attachment, imported without content duplication, and reopened with its style type and size."
  - "The monochrome Cartago asset uses the supplied exact geometry, retains both semicircles, removes the outer frame and canvas margin, exposes no hex colors, and uses `currentColor`; the colored original remains a separate asset."
- shipped-in: `26689ed2fdb3`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: minimax-m3.1-flash
- review-log: approved by minimax-m3.1-flash — verified at cafcd1519be0, validate exit 0 and tests 76/76 claimed, no recorded run cited; acceptance 10/10: (1) Independent run: 76 pass, 0 fail, 1350 assertions across all 5 preview spec files. (2) Independent and landing certification runs both returned exit 0 / validate PASS. (3) Browser draft produced one canvas with Save/Open/Download non-exportable; explicit /api/render returned 200 and Save in .viewer-tools became enabled. (4) Measured body scroll equal viewport; 1440 panel heights 710/710, editor overflow auto, viewer overflow auto; footer visible at every desktop size. (5) 900/390 measurements had no positive horizontal overflow; mobile modal was 346px inside a 390px viewport and code previews stacked. (6) Browser: 3 figures labeled 1/3, 2/3, 3/3; fit-all viewer clientHeight 578 and scrollHeight 578; workspace/panel heights unchanged. (7) Browser recorded zero requests at 500ms and one after 1s; app captures autoPreviewRevision before await; no setStatus('previewApplied') remains. (8) Less unit compile and 200 preview; real SCSS and Sass previews 200; SDK generator carries styleType; remote Less import test rejects. (9) Browser modal displayed both code sources, stored Less styleType, export returned 200 attachment/no-store, import merged Sass without duplicates, and updateUse… (10) Asset tests and browser fetch: 5 paths, 10 currentColor, 0 hex, viewBox 117.285 73.79 859.95 933.83, M161.71 and M812.5 present; colored cartago.svg remains se… — Independent review of landed cafcd151 passed; every acceptance criterion is mapped to executed tests or browser evidence.

### S2 — Syntax-highlight template code in the modal
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse highlightHtml and highlightCss in renderTemplatePreview; write only escaped highlighter output to innerHTML, keep counts/style type separate, and scope the modal label color selector so it cannot override tk-* token colors.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and verifies that both template modal previews use the existing escaped HTML/CSS highlighters."
  - "A browser-opened template modal shows distinct colored token spans for HTML and stylesheet code, with no raw HTML injection or code text regression."
- shipped-in: `920766505a10`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: minimax-m3.1-flash
- review-log: approved by minimax-m3.1-flash — verified at c97311513d14, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 2/2: (1) Independent execution: 27 pass, 0 fail, 902 assertions; static audit found highlightHtml and highlightCss assigned to innerHTML with the old textContent paths … (2) Browser: 42 HTML token spans, 108 style token spans, 9 distinct computed colors, zero raw main elements, and mobile dialog fit with no horizontal overflow; hig… — Independent S2 review passed all focused executable, static, and browser checks.

## acceptance

- `bun test tools/scripts/preview/*.spec.ts --bail` exits 0 and covers viewer, draft/final, repeat/data, SDK, templates, styles, layout and branding contracts.
- `bun run validate` exits 0 with repository conventions unchanged.
- A valid draft stays non-exportable; explicit Generate enables final Save/Open/Download inside the viewer.
- Desktop viewports fit header/main/footer and overflow stays inside editor/viewer; tablet/mobile flow has no horizontal overflow.
- Counted PDFs show numbered pages and the fit modes keep the panel fixed.
- Live preview uses the 1s idle debounce and cannot apply stale work after a newer edit.
- CSS/SCSS/Sass/Less render as declared; Less resolves locally to CSS and remote imports are rejected.
- Personal templates persist source code, rename in place, export/import portably and deduplicate equivalent imports.
- The exact Cartago monochrome asset retains both semicircles, removes the outer frame and margin, and uses `currentColor` while the colored original remains separate.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and verifies that both template modal previews use the existing escaped HTML/CSS highlighters.
- A browser-opened template modal shows distinct colored token spans for HTML and stylesheet code, with no raw HTML injection or code text regression.
