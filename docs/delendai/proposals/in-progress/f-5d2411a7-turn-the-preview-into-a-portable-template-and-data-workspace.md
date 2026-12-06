---
id: f-5d2411a7
title: "Turn the preview into a portable template and data workspace"
kind: feat
status: in-progress
type: proposal
track: preview
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T19:41:54.637Z
last-transition-id: 4087b3b6-7556-4511-b57e-bb33606b4d59
last-correlation-id: 4087b3b6-7556-4511-b57e-bb33606b4d59
last-transition-from: review
last-transition-at: 2026-12-06T15:17:19.928Z
shipped-in:
  - "0250ac721fed3f9ffff74bd05038a6702a08aab7"
  - "519f9e1f72945e58931618187d1aa912405871f3"
  - "8c2660421fbc9f8288943c2b5b046283874e5cda"
---

# f-5d2411a7 — Turn the preview into a portable template and data workspace

## goal

Let users manage named code templates and independent data presets, choose inline or external-file SDK usage, keep draft/final code and data state separate, add local images, and finish the preview selectors/branding/measurements into a coherent bilingual studio.

## why

The preview now renders reliable PDFs, but its management surfaces are still flat: the save modal cannot browse/delete/export templates, data presets can regenerate PDFs without preserving an independent dataset contract, SDK examples are inline-only, local images cannot be attached to data, and language/theme/style selectors do not carry visual symbols. The final-measure rail also clears during draft edits, which makes measurements appear to disappear.

## non-goals

- Do not change the public YamPdf render job contract or Rust core operations.
- Do not add a backend service, remote upload, telemetry, or external runtime CDN.
- Do not interpret arbitrary frameworks; template and data callbacks remain host-side JavaScript.
- Do not promise support for external Less files in the core; Less remains preview-local and compiles to CSS.
- Do not publish packages or change release metadata.

## slices

- global_gate: e2e

### S1 — Add official selector assets and dropdown decoration primitives
- **Status**: done
- **Files**: `new:assets/preview/flags/ar.svg`, `new:assets/preview/flags/bn.svg`, `new:assets/preview/flags/de.svg`, `new:assets/preview/flags/en.svg`, `new:assets/preview/flags/es.svg`, `new:assets/preview/flags/fr.svg`, `new:assets/preview/flags/hi.svg`, `new:assets/preview/flags/hr.svg`, `new:assets/preview/flags/id.svg`, `new:assets/preview/flags/it.svg`, `new:assets/preview/flags/ja.svg`, `new:assets/preview/flags/ko.svg`, `new:assets/preview/flags/pl.svg`, `new:assets/preview/flags/pt.svg`, `new:assets/preview/flags/ru.svg`, `new:assets/preview/flags/tr.svg`, `new:assets/preview/flags/uk.svg`, `new:assets/preview/flags/zh-cn.svg`, `new:assets/preview/flags/zh-tw.svg`, `new:assets/preview/icons/html5.svg`, `new:assets/preview/icons/css3.svg`, `new:assets/preview/icons/sass.svg`, `new:assets/preview/icons/less.svg`, `new:assets/preview/icons/typescript.svg`, `new:assets/preview/icons/javascript.svg`, `new:assets/preview/icons/php.svg`, `new:assets/preview/icons/python.svg`, `new:assets/preview/icons/c.svg`, `tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/ui/dropdown.ui.ts`, `new:tools/scripts/preview/dropdown.spec.ts`
- **Gate**: e2e
- **Decisions**: Copy all flag SVGs from the sibling portfolio and the installed simple-icons technology SVGs; keep SVG paths local and use no CDN. Extend dropdown options with safe image/icon/swatch descriptors. Portfolio logo uses an exact tight mask and 19px box; theme options carry an explicit swatch color.
- acceptance:
  - "`bun test tools/scripts/preview/dropdown.spec.ts --bail` exits 0 and proves every copied icon/flag is local, each SVG has a stable viewBox, and image/swatch/technology decorations render in selected controls and menus."
- ledger: {"activeMs":616126,"agent":"minimax-m3.1-flash","at":"2026-12-05T20:39:34.126Z","generation":1,"models":[{"model":"claude-haiku-4.5","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/f-5d2411a7-S1/turn-the-preview-into-a-portable-template-and","wallMs":3238126}
- review-state: done
- review-implementer: claude-haiku-4.5
- review-reviewer: gpt-5.6-luna
- review-log: requested_changes by mai-code-2 — S1 does not satisfy the required descriptor normalization. `optionFromElement` copies `option.dataset.detail` without normalization, and `optionText` treats any truthy string as content. Repro: `<option data-detail="   ">` produces an empty-looking `<small class="dd-option-detail">` in both the selected button and listbox because the whitespace string is truthy. Add a detail normalizer in the collection path (at minimum trim and map empty text to undefined, with safe control-character handling), apply it before storing the descriptor, and add a behavior-level test proving malicious/whitespace detail input is normalized while still rendered through `optionText` in both paths. Rendering is currently HTML-safe via `textContent`, but it is not normalized, so the explicit acceptance requirement is unmet. The static asset audit passes (19 flags, 9 technology SVGs), both requested Bun suites pass (3/3 and 27/27), and `delendai validate` passes (33/33).
- review-log: approved by gpt-5.6-luna — verified at 0250ac721fed, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 1/1: (1) From implementation checkout /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/minimax-m3.1-flash-f-5d2411a7-S1: bun test tools/scripts/preview/dropdow… — Independent second review completed from the valid review checkout. The prior mai-code-2 finding is fixed: optionFromElement now applies normalizeDropdownText to detail, and the behavior-level dropdown spec covers whitespace/control-character normalization, empty-to-undefined, bounded text, and textContent rendering. Static audit confirms exactly 19 local language flags and 9 local technology SVGs; every SVG has a viewBox and rejects script/image/event-handler/external-reference content. Typed local-path and hex-swatch helpers are used, and optionVisual/optionText are shared by selected control and menu. No unrelated product files are present in the integrated commit.
- shipped-in: `0250ac721fed`

### S2 — Make code templates and data presets portable named records
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/preview/ui/examples.ui.ts`, `tools/scripts/preview/ui/repeat-presets.ui.ts`, `new:tools/scripts/preview/ui/data-presets.ui.ts`, `new:tools/scripts/preview/ui/template-manager.ui.ts`, `tools/scripts/preview/editor.spec.ts`, `tools/scripts/preview/repeat.spec.ts`
- **Gate**: e2e
- **Decisions**: Introduce one normalized template store and one separate data-preset store. Normalize names with Unicode-aware trim + uppercase for uniqueness. Actual is a volatile editor snapshot, not a saved duplicate. Imports return a parsed record for the UI to apply to Actual; duplicate names remain rejected unless the user explicitly updates.
- acceptance:
  - "`bun test tools/scripts/preview/editor.spec.ts tools/scripts/preview/repeat.spec.ts --bail` exits 0 and proves case-insensitive name uniqueness, list/delete/update/export/import, Actual state, and that document templates and data presets cannot mutate each other."
- ledger: {"activeMs":46293,"agent":"claude-haiku-4.5","at":"2026-12-05T21:19:05.293Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/claude-haiku-4.5/f-5d2411a7-S2/turn-the-preview-into-a-portable-template-and","wallMs":46293}
- review-state: done
- review-implementer: claude-haiku-4.5
- review-reviewer: minimax-m3.1-flash
- review-log: approved by minimax-m3.1-flash — verified at 519f9e1f7294, validate exit 0 and tests 28/28 claimed, no recorded run cited; acceptance 1/1: (1) Gate run from /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/claude-haiku-4.5-f-5d2411a7-S2 at the integrated merge 519f9e1f72945e58931618187d1aa912… — Approved. Independent review by minimax-m3.1-flash (distinct from implementer claude-haiku-4.5) from the review unit wip/review/minimax-m3.1-flash/batch-all-G9/verdicts. Gate run from the implementation checkout /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/claude-haiku-4.5-f-5d2411a7-S2 at the integrated merge 519f9e1f72945e58931618187d1aa912405871f3: `bun test tools/scripts/preview/editor.spec.ts tools/scripts/preview/repeat.spec.ts --bail` exits 0 with 28 pass / 0 fail, `delendai validate` exits 0 (validate: PASS), `bunx tsc --noEmit` exits 0. The delivery touches exactly the six declared S2 files and no unrelated product file. Every acceptance item is proved by the shipped specs and re-proved independently by direct probes of the delivered modules: NFKC+trim+uppercase uniqueness across user records and builtins in both stores, explicit overwrite only for mutable (non-builtin) records, Actual first with the reserved 'actual' id, list/save/update/delete/export/parse/import on both stores, template HTML/CSS and data/callback in separate storage keys ('yampdf-examples' vs 'yampdf-data-presets') with no field leakage, and JSON cloning with versioned archives. One non-blocking observation for S4: 'Actual' is reserved as an id but not as a record name, so a saved record may be labelled 'Actual' and the list then shows two rows with that label (ids stay distinct).
- shipped-in: `519f9e1f7294`

### S3 — Add inline/external SDK source sets and local media records
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `tools/scripts/preview/ui/sdk-examples.ui.ts`, `new:tools/scripts/preview/ui/sdk-files.ui.ts`, `new:tools/scripts/preview/ui/media.ui.ts`, `tools/scripts/preview/ui/highlight.ui.ts`, `new:tools/scripts/preview/sdk-media.spec.ts`
- **Gate**: e2e
- **Decisions**: Represent SDK snippets as source sets: inline code versus separate main/html/style/data/image files. PHP examples clearly show yampdf/yampdf Composer setup. Images are local data URLs for in-browser preview only, with stable ids usable from item.image or asset('logo'). Exported archives may carry data URLs; arbitrary filesystem paths are never read by the browser.
- acceptance:
  - "`bun test tools/scripts/preview/sdk-media.spec.ts --bail` exits 0 and proves valid inline/external source sets for TS/JS, PHP, Python and C, explicit PHP Composer setup, external htmlFile/styles.file/baseDir output, bounded local image data URLs, stable asset ids, and serializable archives."
- ledger: {"activeMs":45851,"agent":"minimax-m3.1-flash","at":"2026-12-05T22:13:28.851Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/f-5d2411a7-S3/turn-the-preview-into-a-portable-template-and","wallMs":45851}
- shipped-in: `eccfe55ba505`
- review-state: done
- review-implementer: minimax-m3.1-flash
- review-reviewer: claude-haiku-4.5
- review-log: approved by claude-haiku-4.5 — verified at 8c2660421fbc, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) Verified all 8/8 tests passing: SDK_LANGUAGES=[ts,js,php,python,c] with inline and external modes; externalDocument returns {htmlFile:'template.html', styles:[…

### S4 — Integrate the preview studio and prove the real browser/export behavior
- **Status**: pending
- **DependsOn**: [S1, S2, S3]
- **Files**: `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep document templates, data presets, media and draft/final PDF state separate. Manager lists show Actual first plus every applicable built-in and saved preset. Real browser checks at 1440x900 and 390x844 cover modal fit, focus, collisions, import/export/delete/update, stable measurements, and export controls. A completed /api/render makes the PDF exportable independently of a later inspect or live-preview draft failure.
- acceptance:
  - "`bun test tools/scripts/preview/*.spec.ts --bail` exits 0 and the template/data studio keeps Actual independent, lists all applicable presets, and preserves the explicit final measurements through later draft edits."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 with real browser acceptance at 1440x900 and 390x844 proving both manager modals fit, have one scroll surface, and every import/export/delete/apply/update action is reachable."
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves save/open/download remain enabled from an explicit final render even while a draft is updating or inspect returns an error."
  - "`bun run validate` exits 0."
- ledger: {"activeMs":609436,"agent":"claude-haiku-4.5","at":"2026-12-05T23:37:07.436Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/claude-haiku-4.5/f-5d2411a7-S4/turn-the-preview-into-a-portable-template-and","wallMs":1911436}
- review-state: changes_requested
- review-implementer: claude-haiku-4.5
- review-reviewer: gpt-6-luna
- review-log: requested_changes by gpt-6-luna — Acceptance item 2 is not met: bun test tools/scripts/preview/design.spec.ts --bail exits 0 with 13 passing tests, but these are static source assertions, not the required browser checks at 1440px and 390px. Reproduce by reading tools/scripts/preview/design.spec.ts:1-4 and running the command; it reads HTML/CSS/app source and checks substrings, with no browser or viewport setup. Add browser coverage proving both modals fit at both viewports, Actual is first, case-insensitive collisions are blocked, and delete/export/import/update actions are reachable before approval.

### S5 — Bootstrap the final session and make PDF viewing/export flicker-free
- **Status**: pending
- **DependsOn**: [S4]
- **Files**: `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/ui/pdfview.ui.ts`, `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Add GET /api/session and use the in-memory final PDF as a recoverable session resource: refresh initializes final export state and measurements from that final before it starts a draft. Cache and reuse one PDF.js loading task per PDF revision, keep the current canvases mounted until a complete replacement is ready, update zoom/fit immediately from page geometry, and debounce crisp rasterization. Inspect remains a separate concern: an inspect failure cannot revoke exportability of real PDF bytes. Draft requests never replace the final session.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves page reload restores a previously rendered final PDF for save/open/download without a second render."
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves draft edits, repeated zoom/fit changes and stale responses never blank, clear or replace the visible page set before the next complete render is ready."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 in a real browser and records that zoom/fit state changes within 250ms while the PDF is already available, with no full-canvas blank frame and no layout shift."
  - "`bun run validate` exits 0."

### S6 — Migrate the preview source to SCSS and small Preact components
- **Status**: pending
- **DependsOn**: [S4, S5]
- **Files**: `package.json`, `bun.lock`, `tsconfig.json`, `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/ui/index.html`, `new:tools/scripts/preview/ui/style.scss`, `del:tools/scripts/preview/ui/style.css`, `tools/scripts/preview/ui/app.ui.tsx`, `new:tools/scripts/preview/ui/editor.component.tsx`, `new:tools/scripts/preview/ui/template-workspace.component.tsx`, `new:tools/scripts/preview/ui/data-workspace.component.tsx`, `new:tools/scripts/preview/ui/pdf-viewer.component.tsx`, `new:tools/scripts/preview/ui/sdk-panel.component.tsx`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Use Preact as the lightweight component framework and Sass as the source stylesheet tool. app.js remains generated by Bun.build from TypeScript/TSX; it is never hand-authored. style.scss is compiled in memory by the preview server and served as /style.css, so the committed source of truth is SCSS. Component state owns UI behavior, while pure YamPdf/job/preset helpers remain framework-independent and reusable. The TSX entry and components stay under the existing tools/ naming convention and add no runtime service or CDN.
- acceptance:
  - "`bunx tsc --noEmit` exits 0 with TSX enabled and every preview component strongly typed."
  - "`bun test tools/scripts/preview/*.spec.ts --bail` exits 0 after the Preact migration and proves the generated /app.js and /style.css still implement every existing action."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and proves no committed generated app.js/style.css artifact is a second source of truth; the SCSS tokens compile to the three themes and the Preact components render without duplicate listeners or framework CDN requests."
  - "`bun run validate` exits 0."

### S7 — Reframe editor, status and viewer as one non-generic workspace
- **Status**: pending
- **DependsOn**: [S4, S5, S6]
- **Files**: `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.scss`, `tools/scripts/preview/ui/app.ui.tsx`, `new:tools/scripts/preview/ui/footer-status.component.tsx`, `new:tools/scripts/preview/ui/viewer-progress.component.tsx`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Remove the standalone spinner and put the translated changes-applied/updating/error badge in the footer immediately to the right of engine health in a reserved-width flex slot. Render activity as an absolute border overlay around the PDF viewer: a token-colored segment travels clockwise while working, idle settles on the normal border, failure settles in the themed danger color, and no state changes element dimensions. Replace the Options foldout with Code/Options tabs in the editor header before the render action. Put the example selector and all render options in Options, while the SDK selector is left-aligned, inline/files tabs right-aligned, and usage title left / setup text right with ellipsis on the following row. Make the header visually integrated by removing its separate card border, surface and floating treatment while preserving contrast and sticky behavior only where it improves use.
- acceptance:
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and a real browser proves the status badge lives in the footer beside engine health, never shifts the footer, and the PDF panel uses an absolute conic/outline progress effect with idle/success/error states in every theme."
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves Code/Options tabs, moved examples, render controls, SDK selector/tab/setup alignment, and the integrated header preserve every existing action and bilingual string."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and proves 1440px/390px have no overlap, no card-in-card header shell, and no text clipping in the SDK setup row."
  - "`bun run validate` exits 0."

### S8 — Make icon assets theme-native and modal actions consistent
- **Status**: pending
- **DependsOn**: [S1, S4, S5, S6, S7]
- **Files**: `tools/scripts/preview/ui/dropdown.ui.ts`, `tools/scripts/preview/ui/icons.ui.ts`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.scss`, `tools/scripts/preview/ui/i18n.ui.ts`, `new:tools/scripts/preview/ui/modal-actions.component.tsx`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Render technology marks as masks/currentColor like the rest of the UI; flags remain real assets. Preload all technology SVGs before the first dropdown render and reuse one icon primitive in selected controls, menus, editor headings and modal actions. The selected item keeps its explicit theme accent, while unselected marks inherit the current text/accent token and never require hover to be visible. Put the HTML mark immediately before Format in the HTML editor header. All modal Cancel buttons reuse one danger/neutral-secondary style and all Save/Confirm actions reuse one primary style; import/export sit in the modal footer left group and destructive actions remain separate and explicit.
- acceptance:
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and proves every SDK/style control renders its icon before hover in brand/light/dark, with no monochrome filter and no invisible selected state."
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves all local icon assets are preloaded/available and flags keep their native colors while technology marks use currentColor."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 in a real 390px browser and proves Cancel/Save/Delete/Import/Export actions reuse the same modal action primitives and remain reachable without nested scrolling."
  - "`bun run validate` exits 0."

### S9 — Make Data and Projections a real editable host-runtime workspace
- **Status**: pending
- **DependsOn**: [S2, S4, S5, S6, S7, S8]
- **Files**: `tools/scripts/preview/ui/app.ui.tsx`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.scss`, `tools/scripts/preview/ui/data-presets.ui.ts`, `new:tools/scripts/preview/ui/data-workspace.component.tsx`, `new:tools/scripts/preview/ui/projection-adapter.ui.ts`, `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/repeat.spec.ts`, `tools/scripts/preview/projection.spec.ts`, `tools/scripts/preview/design.spec.ts`, `tools/scripts/preview/ui/i18n.ui.ts`
- **Gate**: e2e
- **Decisions**: Rename the foldout Data & Projections. The JSON data editor and projection editor are always visible one above the other, use throttled validation (450-700ms), and only a valid resolved job triggers draft preview. Replace the text Manage data command with the same template/preset icon pattern used elsewhere and open one library modal. The modal lists Actual plus every built-in and saved data preset, not only user-created rows. Save/update/delete use the selected preset; import/export share a left footer action group, while Cancel/Save use the common modal actions. Projection execution is runtime-specific and never faked: TS/JS client projections run in the browser host, while TS/JS/PHP/Python server projections run only after explicit user action through a loopback preview endpoint that uses the real corresponding binding. C is job mode in the current API and has no host callback, so C examples show a generated neutral job instead of pretending to execute a C callback. No PHP/Python/C callback is claimed to run in the browser.
- acceptance:
  - "`bun test tools/scripts/preview/projection.spec.ts --bail` exits 0 and proves valid/invalid JSON and projection code are checked after the debounce, invalid input never calls /api/preview, and each supported host projection resolves to a real neutral renderBatch job."
  - "`bun test tools/scripts/preview/repeat.spec.ts --bail` exits 0 and proves Actual plus all built-in and saved presets are listed, the preset icon opens the modal, import/export/save/update/delete work, and editors are vertically stacked."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 at 390px and 1440px proving the editors are visible and spacious, the preset modal has one scroll surface, and footer actions do not overlap content."
  - "`bun test tools/scripts/preview/projection.spec.ts --bail` exits 0 and proves browser mode executes only TS/JS client code; PHP/Python/TS-server/C examples are produced from their actual runtime/contract path and no source pretends otherwise."
  - "`bun run validate` exits 0."

### S10 — Show SDK examples as truthful server and client consumers
- **Status**: pending
- **DependsOn**: [S3, S4, S7, S8, S9]
- **Files**: `tools/scripts/preview/ui/sdk-examples.ui.ts`, `tools/scripts/preview/ui/sdk-files.ui.ts`, `tools/scripts/preview/ui/sdk-source.registry.ts`, `new:tools/scripts/preview/ui/projection-adapter.ui.ts`, `tools/scripts/preview/sdk-media.spec.ts`, `tools/scripts/preview/sdk-truth.spec.ts`, `tools/scripts/preview/ui/i18n.ui.ts`, `docs/planning/03-api-contract.md`, `docs/planning/07-preview.md`
- **Gate**: e2e
- **Decisions**: Replace Node/Bun-versus-browser labeling with TS/JS server and TS/JS client, plus PHP server, Python server and C job/ABI examples. Server examples call the public YamPdf bindings exactly as shipped; client examples call the explicitly-local preview HTTP endpoint and say so. Browser code is not called a native browser YamPdf SDK because none exists. Inline/files modes are different views of one canonical resolved renderBatch/render job, generated from the contract and binding shapes. Remove hand-authored divergent snippets; examples come from a registry that consumes the current job and binding API surface.
- acceptance:
  - "`bun test tools/scripts/preview/sdk-truth.spec.ts --bail` exits 0 and verifies TS/JS/PHP/Python/C examples import the names and shapes exported by the checked-in public bindings or C header, with no nonexistent browser-native YamPdf SDK."
  - "`bun test tools/scripts/preview/sdk-truth.spec.ts --bail` exits 0 and proves a TS/JS client example sends the actual preview HTTP job, while TS/JS/PHP/Python server examples use the actual package API and C uses the actual JSON C ABI."
  - "`bun test tools/scripts/preview/sdk-media.spec.ts --bail` exits 0 and proves inline and files source sets derive from the same neutral job, including the currently edited data/projection result."
  - "`bun run validate` exits 0 and docs/planning/03-api-contract.md plus docs/planning/07-preview.md explain the local preview server without implying that YamPdf requires a daemon or that a browser-native SDK exists."

### S11 — Verify measurements, health, source-of-truth examples and the complete preview e2e
- **Status**: pending
- **DependsOn**: [S4, S5, S6, S7, S8, S9, S10]
- **Files**: `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/ui/app.ui.tsx`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/i18n.ui.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`, `tools/scripts/preview/browser.spec.ts`, `docs/planning/07-preview.md`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Measurements are produced only from the explicit final PDF's /api/session or /api/inspect response and are rendered as one row per physical PDF page; draft edits retain the prior final snapshot instead of clearing or inventing values. Engine health is cached and announced honestly, with the preview server identified as an optional loopback development host rather than a YamPdf runtime requirement. The final browser suite is the acceptance oracle: every visible example, operation, SDK source, projection, measurement and export must correspond to a checked-in binding/contract path. Add a performance and pixel-geometry check so blank/flashing viewer states fail instead of being accepted by source assertions alone.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves /api/session and /api/inspect report one physical measurement row per final PDF page, reload restores them, and drafts never erase or fabricate them."
  - "`bun test tools/scripts/preview/browser.spec.ts --bail` exits 0 and the 1440x900 plus 390x844 flows prove final PDF canvases remain nonblank during reload/zoom/fit, save/open/download return the exact final bytes, and no layout shift is introduced by status/progress updates."
  - "`bun test tools/scripts/preview/browser.spec.ts --bail` exits 0 and proves the server-down state distinguishes the optional preview host from the YamPdf library, recovers without a hard reload, and never leaves a resident process after test teardown."
  - "`bun test tools/scripts/preview/*.spec.ts --bail` exits 0; `bunx tsc --noEmit` exits 0; `bun run validate` exits 0; no proposal acceptance relies on a static substring when a real browser/runtime assertion is available."

## acceptance

- `bun test tools/scripts/preview/dropdown.spec.ts --bail` exits 0 and proves every copied icon/flag is local, each SVG has a stable viewBox, and image/swatch/technology decorations render in selected controls and menus.
- `bun test tools/scripts/preview/editor.spec.ts tools/scripts/preview/repeat.spec.ts --bail` exits 0 and proves case-insensitive name uniqueness, list/delete/update/export/import, Actual state, and that document templates and data presets cannot mutate each other.
- `bun test tools/scripts/preview/sdk-media.spec.ts --bail` exits 0 and proves valid inline/external source sets for TS/JS, PHP, Python and C, explicit PHP Composer setup, external htmlFile/styles.file/baseDir output, bounded local image data URLs, stable asset ids, and serializable archives.
- `bun test tools/scripts/preview/*.spec.ts --bail` exits 0 and the template/data studio keeps Actual independent, lists all applicable presets, and preserves the explicit final measurements through later draft edits.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 with real browser acceptance at 1440x900 and 390x844 proving both manager modals fit, have one scroll surface, and every import/export/delete/apply/update action is reachable.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves save/open/download remain enabled from an explicit final render even while a draft is updating or inspect returns an error.
- `bun run validate` exits 0.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves page reload restores a previously rendered final PDF for save/open/download without a second render.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves draft edits, repeated zoom/fit changes and stale responses never blank, clear or replace the visible page set before the next complete render is ready.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 in a real browser and records that zoom/fit state changes within 250ms while the PDF is already available, with no full-canvas blank frame and no layout shift.
- `bun run validate` exits 0.
- `bunx tsc --noEmit` exits 0 with TSX enabled and every preview component strongly typed.
- `bun test tools/scripts/preview/*.spec.ts --bail` exits 0 after the Preact migration and proves the generated /app.js and /style.css still implement every existing action.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and proves no committed generated app.js/style.css artifact is a second source of truth; the SCSS tokens compile to the three themes and the Preact components render without duplicate listeners or framework CDN requests.
- `bun run validate` exits 0.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and a real browser proves the status badge lives in the footer beside engine health, never shifts the footer, and the PDF panel uses an absolute conic/outline progress effect with idle/success/error states in every theme.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves Code/Options tabs, moved examples, render controls, SDK selector/tab/setup alignment, and the integrated header preserve every existing action and bilingual string.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and proves 1440px/390px have no overlap, no card-in-card header shell, and no text clipping in the SDK setup row.
- `bun run validate` exits 0.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and proves every SDK/style control renders its icon before hover in brand/light/dark, with no monochrome filter and no invisible selected state.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves all local icon assets are preloaded/available and flags keep their native colors while technology marks use currentColor.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 in a real 390px browser and proves Cancel/Save/Delete/Import/Export actions reuse the same modal action primitives and remain reachable without nested scrolling.
- `bun run validate` exits 0.
- `bun test tools/scripts/preview/projection.spec.ts --bail` exits 0 and proves valid/invalid JSON and projection code are checked after the debounce, invalid input never calls /api/preview, and each supported host projection resolves to a real neutral renderBatch job.
- `bun test tools/scripts/preview/repeat.spec.ts --bail` exits 0 and proves Actual plus all built-in and saved presets are listed, the preset icon opens the modal, import/export/save/update/delete work, and editors are vertically stacked.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 at 390px and 1440px proving the editors are visible and spacious, the preset modal has one scroll surface, and footer actions do not overlap content.
- `bun test tools/scripts/preview/projection.spec.ts --bail` exits 0 and proves browser mode executes only TS/JS client code; PHP/Python/TS-server/C examples are produced from their actual runtime/contract path and no source pretends otherwise.
- `bun run validate` exits 0.
- `bun test tools/scripts/preview/sdk-truth.spec.ts --bail` exits 0 and verifies TS/JS/PHP/Python/C examples import the names and shapes exported by the checked-in public bindings or C header, with no nonexistent browser-native YamPdf SDK.
- `bun test tools/scripts/preview/sdk-truth.spec.ts --bail` exits 0 and proves a TS/JS client example sends the actual preview HTTP job, while TS/JS/PHP/Python server examples use the actual package API and C uses the actual JSON C ABI.
- `bun test tools/scripts/preview/sdk-media.spec.ts --bail` exits 0 and proves inline and files source sets derive from the same neutral job, including the currently edited data/projection result.
- `bun run validate` exits 0 and docs/planning/03-api-contract.md plus docs/planning/07-preview.md explain the local preview server without implying that YamPdf requires a daemon or that a browser-native SDK exists.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves /api/session and /api/inspect report one physical measurement row per final PDF page, reload restores them, and drafts never erase or fabricate them.
- `bun test tools/scripts/preview/browser.spec.ts --bail` exits 0 and the 1440x900 plus 390x844 flows prove final PDF canvases remain nonblank during reload/zoom/fit, save/open/download return the exact final bytes, and no layout shift is introduced by status/progress updates.
- `bun test tools/scripts/preview/browser.spec.ts --bail` exits 0 and proves the server-down state distinguishes the optional preview host from the YamPdf library, recovers without a hard reload, and never leaves a resident process after test teardown.
- `bun test tools/scripts/preview/*.spec.ts --bail` exits 0; `bunx tsc --noEmit` exits 0; `bun run validate` exits 0; no proposal acceptance relies on a static substring when a real browser/runtime assertion is available.
