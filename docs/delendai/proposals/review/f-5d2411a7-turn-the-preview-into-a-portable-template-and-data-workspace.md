---
id: f-5d2411a7
title: "Turn the preview into a portable template and data workspace"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T19:41:54.637Z
last-transition-id: c40f03ea-4f8c-4884-8841-cc14e7b08ac8
last-correlation-id: c40f03ea-4f8c-4884-8841-cc14e7b08ac8
last-transition-from: in-progress
last-transition-at: 2026-12-05T22:13:29.905Z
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

### S4 — Integrate the template/data/media studio and visible measurement state
- **Status**: pending
- **DependsOn**: [S1, S2, S3]
- **Files**: `tools/scripts/preview/ui/app.ui.ts`, `tools/scripts/preview/ui/index.html`, `tools/scripts/preview/ui/style.css`, `tools/scripts/preview/preview.script.ts`, `tools/scripts/preview/preview.spec.ts`, `tools/scripts/preview/design.spec.ts`, `tools/scripts/preview/ui/i18n.ui.ts`
- **Gate**: e2e
- **Decisions**: Use a two-pane modal for templates and another for data presets. Highlight JSON with a dedicated escaped highlighter and callback JS with a safe code highlighter. Keep document HTML/CSS and data JSON/callback in separate state. Imports close only after successful merge/apply-to-Actual. Preserve last final measurements and label them accurately while drafts update. Reuse the existing animated dropdown system; selected rows and menus show icons/flags/swatches consistently.
- acceptance:
  - "`bun test tools/scripts/preview/*.spec.ts --bail` exits 0 with template/data modal lists, syntax-highlighted JSON/callback editors, SDK inline/files tabs, icon selectors, media inputs, persistent final measurements, and successful import/apply/close behavior covered."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and the browser checks prove the 1440px/390px template and data modals fit, Actual is first, case-insensitive collisions are blocked, and delete/export/import/update actions are reachable."
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves an explicit final render keeps real pages/size/encryption visible during later drafts, labelled as prior final measurements, while language/theme/technology dropdowns show local icons and the portfolio mark remains a flush 19px box."
  - "`bun run validate` exits 0."
- ledger: {"activeMs":609436,"agent":"claude-haiku-4.5","at":"2026-12-05T23:37:07.436Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/claude-haiku-4.5/f-5d2411a7-S4/turn-the-preview-into-a-portable-template-and","wallMs":1911436}
- review-state: changes_requested
- review-implementer: claude-haiku-4.5
- review-reviewer: gpt-6-luna
- review-log: requested_changes by gpt-6-luna — Acceptance item 2 is not met: bun test tools/scripts/preview/design.spec.ts --bail exits 0 with 13 passing tests, but these are static source assertions, not the required browser checks at 1440px and 390px. Reproduce by reading tools/scripts/preview/design.spec.ts:1-4 and running the command; it reads HTML/CSS/app source and checks substrings, with no browser or viewport setup. Add browser coverage proving both modals fit at both viewports, Actual is first, case-insensitive collisions are blocked, and delete/export/import/update actions are reachable before approval.

## acceptance

- `bun test tools/scripts/preview/dropdown.spec.ts --bail` exits 0 and proves every copied icon/flag is local, each SVG has a stable viewBox, and image/swatch/technology decorations render in selected controls and menus.
- `bun test tools/scripts/preview/editor.spec.ts tools/scripts/preview/repeat.spec.ts --bail` exits 0 and proves case-insensitive name uniqueness, list/delete/update/export/import, Actual state, and that document templates and data presets cannot mutate each other.
- `bun test tools/scripts/preview/sdk-media.spec.ts --bail` exits 0 and proves valid inline/external source sets for TS/JS, PHP, Python and C, explicit PHP Composer setup, external htmlFile/styles.file/baseDir output, bounded local image data URLs, stable asset ids, and serializable archives.
- `bun test tools/scripts/preview/*.spec.ts --bail` exits 0 with template/data modal lists, syntax-highlighted JSON/callback editors, SDK inline/files tabs, icon selectors, media inputs, persistent final measurements, and successful import/apply/close behavior covered.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 and the browser checks prove the 1440px/390px template and data modals fit, Actual is first, case-insensitive collisions are blocked, and delete/export/import/update actions are reachable.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves an explicit final render keeps real pages/size/encryption visible during later drafts, labelled as prior final measurements, while language/theme/technology dropdowns show local icons and the portfolio mark remains a flush 19px box.
- `bun run validate` exits 0.
