---
id: f-5d2411a7
title: "Make the preview a source-of-truth YamPdf component studio"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T19:41:54.637Z
last-transition-id: c05c0ac1-d5ab-49ef-8e9e-45d33adfe565
last-correlation-id: c05c0ac1-d5ab-49ef-8e9e-45d33adfe565
last-transition-from: in-progress
last-transition-at: 2026-12-07T18:44:41.279Z
shipped-in:
  - "0250ac721fed3f9ffff74bd05038a6702a08aab7"
  - "519f9e1f72945e58931618187d1aa912405871f3"
  - "8c2660421fbc9f8288943c2b5b046283874e5cda"
  - "a6c5344ba7fb6c182674e9b86cd7fd4834419e33"
  - "b3cbadbd2dcf064d7d6520d602671e42aa676328"
  - "61a86222c56e7847f90ba469a0c1c17290c84598"
  - "c5fac91f6b96d0dde9e76000b84a6801ce6"
  - "5212d3d0f3a6e9f083d3741ef74924f9f7e9253d"
  - "652b7fd29bb42f3ec220ad8caf297b6e8bc860a1"
---

# f-5d2411a7 — Make the preview a source-of-truth YamPdf component studio

## goal

Turn the localhost preview into an accurate, fast and maintainable YamPdf laboratory: real final PDF state survives reloads, save/open/download always point at the exact bytes shown, viewer updates do not blank or flash, all visible examples come from the checked-in contract and public bindings, data/projections are directly editable and validated, the editor and SDK surfaces are componentized, and every visual state is bilingual, token-themed and proven in a real browser.

## why

S1-S3 delivered assets, portable stores and source sets, but S4 exposed the remaining product gap: the preview's state is split across the DOM, the server session and independent examples; the visible PDF can exist while export controls stay disabled; PDF.js reconstructs and replaces the page tree on every zoom/fit; measurements can disappear behind draft state; SDK labels imply browser capabilities YamPdf does not expose; and `app.ui.ts` plus `style.css` own too much UI behavior. The source of truth must be the actual YamPdf contract, checked-in bindings and core result, not handwritten demo strings or a second implementation hidden in the preview.

## why this design

- **Preact is the smallest deliberate framework migration.** It provides component state and lifecycle without turning the optional preview into a heavy application framework or duplicating the product core. The public YamPdf API and Rust core stay unchanged.
- **SCSS is source, generated CSS is transport.** `style.scss` owns tokens/components; the loopback preview server compiles it in memory and serves the existing `/style.css` route. No generated CSS or `app.js` is committed as a second source of truth.
- **The server is development infrastructure, not a YamPdf daemon.** YamPdf bindings run locally through the native worker. The preview loopback server only hosts the inspector, invokes the same worker and exposes explicitly scoped HTTP endpoints for the browser client example. Importing YamPdf starts no server.
- **There is no native browser YamPdf SDK today.** TS/JS client examples are honest HTTP consumers of a consumer-owned server endpoint. TS/JS/PHP/Python server examples use the checked-in bindings. C uses the checked-in C ABI/job contract. A label never turns one of these into a capability the project does not ship.
- **Projection execution follows the host runtime.** JS/TS client projections run in the browser on explicit edit; TS/JS/PHP/Python server projections run only through an explicit loopback preview action and the corresponding real binding. C remains job/ABI mode because the public C API has no host callback. Nothing claims arbitrary PHP/Python/C execution in the browser.
- **The PDF is rendered atomically.** New canvases are prepared off-DOM or from cached geometry and replace the old viewer only when complete. Zoom/fit responds immediately from the cached scale, while high-quality rasterization is debounced. Status lives in an absolutely/positionally reserved surface so rendering progress cannot move the DOM.

## architecture

- Neutral source: `core/contract/job.schema.json` plus the checked-in TS/Python/PHP bindings and C header define the supported operations and shapes.
- Preview state: one resolved job is the hand-off boundary; draft state may change, but the explicit final PDF and measurements remain a separate immutable session snapshot.
- Components: `app.ui.tsx` orchestrates shell/session; focused Preact components own Templates, Data & Projections, SDK examples, PDF viewer and footer/status.
- Styling: `style.scss` owns tokens/themes/components; the preview server compiles it to `/style.css` at startup.
- Browser protocol: `/api/preview` is draft-only and cancellable; `/api/render` creates the final session; `/api/session` restores final state; `/api/pdf` and `/api/save` always consume that same final PDF.
- Source generation: SDK snippets and projection output are generated from the resolved neutral job and checked-in binding examples, then validated by language/runtime parsers where available.

## non-goals

- Do not change the public YamPdf render job contract, the Rust core, binding save semantics or release metadata.
- Do not add a production service, daemon requirement, remote document upload, telemetry, CDN or registry publication.
- Do not invent a browser-native YamPdf SDK; the browser client is an HTTP consumer.
- Do not claim that PHP, Python or C callbacks execute in the browser, and do not implement a general framework/template interpreter.
- Do not hide C's lack of a host callback behind fake generated behavior; C stays on the neutral JSON/ABI path.
- Do not ship hand-authored `app.js` or generated CSS as a second implementation.
- Less remains preview-local when relevant and never expands the core's public style types without a separate core proposal.
- Arbitrary projection code execution remains explicit, localhost-only and user-triggered; this preview is not a sandbox for untrusted third-party code.

## slices

- global_gate: e2e

### S1 — Add official selector assets and dropdown decoration primitives
- **Status**: done
- **Files**: `new:assets/preview/flags/ar.svg`, `new:assets/preview/flags/bn.svg`, `new:assets/preview/flags/de.svg`, `new:assets/preview/flags/en.svg`, `new:assets/preview/flags/es.svg`, `new:assets/preview/flags/fr.svg`, `new:assets/preview/flags/hi.svg`, `new:assets/preview/flags/hr.svg`, `new:assets/preview/flags/id.svg`, `new:assets/preview/flags/it.svg`, `new:assets/preview/flags/ja.svg`, `new:assets/preview/flags/ko.svg`, `new:assets/preview/flags/pl.svg`, `new:assets/preview/flags/pt.svg`, `new:assets/preview/flags/ru.svg`, `new:assets/preview/flags/tr.svg`, `new:assets/preview/flags/uk.svg`, `new:assets/preview/flags/zh-cn.svg`, `new:assets/preview/flags/zh-tw.svg`, `new:assets/preview/icons/html5.svg`, `new:assets/preview/icons/css3.svg`, `new:assets/preview/icons/sass.svg`, `new:assets/preview/icons/less.svg`, `new:assets/preview/icons/typescript.svg`, `new:assets/preview/icons/javascript.svg`, `new:assets/preview/icons/php.svg`, `new:assets/preview/icons/python.svg`, `new:assets/preview/icons/c.svg`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/client/dropdown.ui.ts`, `apps/preview/tests/dropdown.spec.ts`
- **Gate**: e2e
- **Decisions**: Copy all flag SVGs from the sibling portfolio and the installed simple-icons technology SVGs; keep SVG paths local and use no CDN. Extend dropdown options with safe image/icon/swatch descriptors. Portfolio logo uses an exact tight mask and 19px box; theme options carry an explicit swatch color.
- acceptance:
  - "`bun test tools/scripts/preview/dropdown.spec.ts --bail` exits 0 and proves every copied icon/flag is local, each SVG has a stable viewBox, and image/swatch/technology decorations render in selected controls and menus."
- ledger: {"activeMs":616126,"agent":"minimax-m3.1-flash","at":"2026-12-05T20:39:34.126Z","generation":1,"models":[{"model":"claude-haiku-4.5","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/f-5d2411a7-S1/turn-the-preview-into-a-portable-template-and","wallMs":3238126}
- review-history: requested_changes by mai-code-2 — S1 does not satisfy the required descriptor normalization. `optionFromElement` copies `option.dataset.detail` without normalization, and `optionText` treats any truthy string as content. Repro: `<option data-detail="   ">` produces an empty-looking `<small class="dd-option-detail">` in both the selected button and listbox because the whitespace string is truthy. Add a detail normalizer in the collection path (at minimum trim and map empty text to undefined, with safe control-character handling), apply it before storing the descriptor, and add a behavior-level test proving malicious/whitespace detail input is normalized while still rendered through `optionText` in both paths. Rendering is currently HTML-safe via `textContent`, but it is not normalized, so the explicit acceptance requirement is unmet. The static asset audit passes (19 flags, 9 technology SVGs), both requested Bun suites pass (3/3 and 27/27), and `delendai validate` passes (33/33).
- review-history: approved by gpt-5.6-luna — verified at 0250ac721fed, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 1/1: (1) From implementation checkout /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/minimax-m3.1-flash-f-5d2411a7-S1: bun test tools/scripts/preview/dropdow… — Independent second review completed from the valid review checkout. The prior mai-code-2 finding is fixed: optionFromElement now applies normalizeDropdownText to detail, and the behavior-level dropdown spec covers whitespace/control-character normalization, empty-to-undefined, bounded text, and textContent rendering. Static audit confirms exactly 19 local language flags and 9 local technology SVGs; every SVG has a viewBox and rejects script/image/event-handler/external-reference content. Typed local-path and hex-swatch helpers are used, and optionVisual/optionText are shared by selected control and menu. No unrelated product files are present in the integrated commit.
- shipped-in: `0250ac721fed`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 652b7fd29bb4, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 1/1: (1) Independent final gpt-6-luna review checkout at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d ran the current aggregate `bun test apps/preview/tests/*.spec.ts --bai…

### S2 — Make code templates and data presets portable named records
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/repeat-presets.ui.ts`, `apps/preview/src/client/data-presets.ui.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/repeat.spec.ts`
- **Gate**: e2e
- **Decisions**: Introduce one normalized template store and one separate data-preset store. Normalize names with Unicode-aware trim + uppercase for uniqueness. Actual is a volatile editor snapshot, not a saved duplicate. Imports return a parsed record for the UI to apply to Actual; duplicate names remain rejected unless the user explicitly updates.
- acceptance:
  - "`bun test tools/scripts/preview/editor.spec.ts tools/scripts/preview/repeat.spec.ts --bail` exits 0 and proves case-insensitive name uniqueness, list/delete/update/export/import, Actual state, and that document templates and data presets cannot mutate each other."
- ledger: {"activeMs":46293,"agent":"claude-haiku-4.5","at":"2026-12-05T21:19:05.293Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/claude-haiku-4.5/f-5d2411a7-S2/turn-the-preview-into-a-portable-template-and","wallMs":46293}
- review-history: approved by minimax-m3.1-flash — verified at 519f9e1f7294, validate exit 0 and tests 28/28 claimed, no recorded run cited; acceptance 1/1: (1) Gate run from /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/claude-haiku-4.5-f-5d2411a7-S2 at the integrated merge 519f9e1f72945e58931618187d1aa912… — Approved. Independent review by minimax-m3.1-flash (distinct from implementer claude-haiku-4.5) from the review unit wip/review/minimax-m3.1-flash/batch-all-G9/verdicts. Gate run from the implementation checkout /home/cartago/_projects/yampdf/.cache/delendai/.worktrees/claude-haiku-4.5-f-5d2411a7-S2 at the integrated merge 519f9e1f72945e58931618187d1aa912405871f3: `bun test tools/scripts/preview/editor.spec.ts tools/scripts/preview/repeat.spec.ts --bail` exits 0 with 28 pass / 0 fail, `delendai validate` exits 0 (validate: PASS), `bunx tsc --noEmit` exits 0. The delivery touches exactly the six declared S2 files and no unrelated product file. Every acceptance item is proved by the shipped specs and re-proved independently by direct probes of the delivered modules: NFKC+trim+uppercase uniqueness across user records and builtins in both stores, explicit overwrite only for mutable (non-builtin) records, Actual first with the reserved 'actual' id, list/save/update/delete/export/parse/import on both stores, template HTML/CSS and data/callback in separate storage keys ('yampdf-examples' vs 'yampdf-data-presets') with no field leakage, and JSON cloning with versioned archives. One non-blocking observation for S4: 'Actual' is reserved as an id but not as a record name, so a saved record may be labelled 'Actual' and the list then shows two rows with that label (ids stay distinct).
- shipped-in: `519f9e1f7294`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 1/1: (1) Independent final gpt-6-luna review at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d passed the current aggregate `bun test apps/preview/tests/*.spec.ts --bail`: 13…

### S3 — Add inline/external SDK source sets and local media records
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `apps/preview/src/client/sdk-examples.ui.ts`, `apps/preview/src/client/sdk-files.ui.ts`, `apps/preview/src/client/media.ui.ts`, `apps/preview/src/client/highlight.ui.ts`, `apps/preview/tests/sdk-media.spec.ts`
- **Gate**: e2e
- **Decisions**: Represent SDK snippets as source sets: inline code versus separate main/html/style/data/image files. PHP examples clearly show yampdf/yampdf Composer setup. Images are local data URLs for in-browser preview only, with stable ids usable from item.image or asset('logo'). Exported archives may carry data URLs; arbitrary filesystem paths are never read by the browser.
- acceptance:
  - "`bun test tools/scripts/preview/sdk-media.spec.ts --bail` exits 0 and proves valid inline/external source sets for TS/JS, PHP, Python and C, explicit PHP Composer setup, external htmlFile/styles.file/baseDir output, bounded local image data URLs, stable asset ids, and serializable archives."
- ledger: {"activeMs":45851,"agent":"minimax-m3.1-flash","at":"2026-12-05T22:13:28.851Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/minimax-m3.1-flash/f-5d2411a7-S3/turn-the-preview-into-a-portable-template-and","wallMs":45851}
- shipped-in: `eccfe55ba505`
- review-history: approved by claude-haiku-4.5 — verified at 8c2660421fbc, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) Verified all 8/8 tests passing: SDK_LANGUAGES=[ts,js,php,python,c] with inline and external modes; externalDocument returns {htmlFile:'template.html', styles:[…
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 1/1: (1) Independent final gpt-6-luna review at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d passed `bun test apps/preview/tests/*.spec.ts --bail`: 137/137 with 3610 assert…

### S4 — Integrate the preview studio and prove the real browser/export behavior
- **Status**: done
- **DependsOn**: [S1, S2, S3]
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/public/index.html`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep document templates, data presets, media and draft/final PDF state separate. Manager lists show Actual first plus every applicable built-in and saved preset. Real browser checks at 1440x900 and 390x844 cover modal fit, focus, collisions, import/export/delete/update, stable measurements, and export controls. A completed /api/render makes the PDF exportable independently of a later inspect or live-preview draft failure.
- acceptance:
  - "`bun test tools/scripts/preview/*.spec.ts --bail` exits 0 and the template/data studio keeps Actual independent, lists all applicable presets, and preserves the explicit final measurements through later draft edits."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 with real browser acceptance at 1440x900 and 390x844 proving both manager modals fit, have one scroll surface, and every import/export/delete/apply/update action is reachable."
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves save/open/download remain enabled from an explicit final render even while a draft is updating or inspect returns an error."
  - "`bun run validate` exits 0."
- ledger: {"activeMs":609436,"agent":"claude-haiku-4.5","at":"2026-12-05T23:37:07.436Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/claude-haiku-4.5/f-5d2411a7-S4/turn-the-preview-into-a-portable-template-and","wallMs":1911436}
- review-history: requested_changes by gpt-6-luna — Acceptance item 2 is not met: bun test tools/scripts/preview/design.spec.ts --bail exits 0 with 13 passing tests, but these are static source assertions, not the required browser checks at 1440px and 390px. Reproduce by reading tools/scripts/preview/design.spec.ts:1-4 and running the command; it reads HTML/CSS/app source and checks substrings, with no browser or viewport setup. Add browser coverage proving both modals fit at both viewports, Actual is first, case-insensitive collisions are blocked, and delete/export/import/update actions are reachable before approval.
- review-history: resubmitted by mai-code-2 — resubmitted; answers the request above: Resubmitted after landing a6c5344; S4 now has real 1440/390 browser proofs and a preview.spec runtime export test.
- review-history: approved by minimax-m3.1-flash — verified at a6c5344ba7fb, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 4/4: (1) Independent review unit ran 100 pass / 0 fail across 7 preview files. (2) Both real browser scenarios passed all modal-fit, one-scroll-surface, action-reachability, collision, import/export/delete/update/apply assertions. (3) Runtime browser smoke passed: controls remained enabled; /api/pdf and download returned 200, %PDF and byte-identical content. (4) bunx tsc --noEmit exited 0 and bun run validate reported validate: PASS. — Approved all declared S4 acceptance criteria from independent execution.
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) Final independent aggregate at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d passed 137/137 with 3610 assertions. Current editor/repeat/preview coverage proved Actu… (2) The final real-browser suite passed browser.spec 3/3 and the included 1440x900/390x844 design flows; modal containment, one scroll surface and template/data ac… (3) The final suite proved final Open and Download remain byte-exact and available while draft updates or inspect errors occur, with the final PDF/session retained… (4) Independent final review recorded `bunx tsc --noEmit` exit 0 and `bun run validate` PASS. The only current-develop diff after 5212 is proposal review metadata,…

### S5 — Bootstrap the final session and make PDF viewing/export flicker-free
- **Status**: done
- **DependsOn**: [S4]
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Add GET /api/session and use the in-memory final PDF as a recoverable session resource: refresh initializes final export state and measurements from that final before it starts a draft. Cache and reuse one PDF.js loading task per PDF revision, keep the current canvases mounted until a complete replacement is ready, update zoom/fit immediately from page geometry, and debounce crisp rasterization. Inspect remains a separate concern: an inspect failure cannot revoke exportability of real PDF bytes. Draft requests never replace the final session.
- acceptance:
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves page reload restores a previously rendered final PDF for save/open/download without a second render."
  - "`bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves draft edits, repeated zoom/fit changes and stale responses never blank, clear or replace the visible page set before the next complete render is ready."
  - "`bun test tools/scripts/preview/design.spec.ts --bail` exits 0 in a real browser and records that zoom/fit state changes within 250ms while the PDF is already available, with no full-canvas blank frame and no layout shift."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-5.6-luna — verified at b3cbadbd2dcf, validate exit 0 and tests 48/48 claimed, no recorded run cited; acceptance 4/4: (1) Independent review run passed 33/33 preview specs; the browser restored final controls, measurements and canvas while /api/session revision stayed unchanged be… (2) The runtime smoke passed stale-response release, repeated-fit pixel sampling and canvas identity/export checks; all 33 preview specs passed. (3) Independent 1440x900 and 390x844 runs passed 15/15; measured zoom response below 250ms with stable frame and nonblank repeated-fit canvas. (4) bunx tsc --noEmit exited 0 and bun run validate reported validate: PASS. — Approved all S5 acceptance criteria after independent Codex execution.
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) Final aggregate `bun test apps/preview/tests/*.spec.ts --bail` passed 137/137 with 3610 assertions; preview.spec and browser.spec together proved /api/session/… (2) The same final run passed the preview and browser stale-response cases: browser.spec was 3/3, including repeated 1440x900 and 390x844 reload/hot-reload/tab/tem… (3) The 137/137 final suite included current real-browser design/browser coverage at 1440 and 390, with geometry responding in-frame, nonblank pixels through fit/z… (4) Independent final review recorded `bunx tsc --noEmit` exit 0 and `bun run validate` PASS; current develop's diff from validated 5212d3d0f3a6e9f083d3741ef74924f…

### S6 — Move the preview into apps/ with Preact and SCSS
- **Status**: done
- **DependsOn**: [S4, S5]
- **Files**: `package.json`, `bun.lock`, `tsconfig.json`, `tools/scripts/validate/validate.script.ts`, `tools/scripts/rust/native.helper.ts`, `tools/scripts/rust/fixtures.script.ts`, `.github/workflows/pr.yml`, `releases/components.json`, `releases/compatibility.json`, `docs/planning/ROADMAP.md`, `docs/versioning.md`, `docs/delendai/AGENT-BOOTSTRAP.md`, `docs/delendai/PROJECT-POLICY.md`, `new:apps/preview/package.json`, `new:apps/preview/public/index.html`, `del:tools/scripts/preview/ui/index.html`, `new:apps/preview/src/server/preview.script.ts`, `del:tools/scripts/preview/preview.script.ts`, `del:tools/scripts/preview/native.helper.ts`, `new:apps/preview/src/client/app.ui.tsx`, `del:tools/scripts/preview/ui/app.ui.ts`, `new:apps/preview/src/client/styles/style.scss`, `del:tools/scripts/preview/ui/style.css`, `new:apps/preview/src/client/components/editor.component.tsx`, `new:apps/preview/src/client/components/template-workspace.component.tsx`, `new:apps/preview/src/client/components/data-workspace.component.tsx`, `new:apps/preview/src/client/components/pdf-viewer.component.tsx`, `new:apps/preview/src/client/dropdown.ui.ts`, `new:apps/preview/src/client/examples.ui.ts`, `new:apps/preview/src/client/footer.ui.ts`, `new:apps/preview/src/client/format.ui.ts`, `new:apps/preview/src/client/highlight.ui.ts`, `new:apps/preview/src/client/i18n.ui.ts`, `new:apps/preview/src/client/icons.ui.ts`, `new:apps/preview/src/client/media.ui.ts`, `new:apps/preview/src/client/page-size.ui.ts`, `new:apps/preview/src/client/pdfjs.d.ts`, `new:apps/preview/src/client/pdfview.ui.ts`, `new:apps/preview/src/client/repeat-presets.ui.ts`, `new:apps/preview/src/client/sdk-examples.ui.ts`, `new:apps/preview/src/client/sdk-files.ui.ts`, `new:apps/preview/src/client/style-compiler.ui.ts`, `new:apps/preview/src/client/template-manager.ui.ts`, `new:apps/preview/src/client/data-presets.ui.ts`, `del:tools/scripts/preview/ui/dropdown.ui.ts`, `del:tools/scripts/preview/ui/examples.ui.ts`, `del:tools/scripts/preview/ui/footer.ui.ts`, `del:tools/scripts/preview/ui/format.ui.ts`, `del:tools/scripts/preview/ui/highlight.ui.ts`, `del:tools/scripts/preview/ui/i18n.ui.ts`, `del:tools/scripts/preview/ui/icons.ui.ts`, `del:tools/scripts/preview/ui/media.ui.ts`, `del:tools/scripts/preview/ui/page-size.ui.ts`, `del:tools/scripts/preview/ui/pdfjs.d.ts`, `del:tools/scripts/preview/ui/pdfview.ui.ts`, `del:tools/scripts/preview/ui/repeat-presets.ui.ts`, `del:tools/scripts/preview/ui/sdk-examples.ui.ts`, `del:tools/scripts/preview/ui/sdk-files.ui.ts`, `del:tools/scripts/preview/ui/style-compiler.ui.ts`, `del:tools/scripts/preview/ui/template-manager.ui.ts`, `del:tools/scripts/preview/ui/data-presets.ui.ts`, `new:apps/preview/tests/view-source.helper.ts`, `new:apps/preview/tests/preview.spec.ts`, `new:apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/dropdown.spec.ts`, `new:apps/preview/tests/editor.spec.ts`, `new:apps/preview/tests/sdk-media.spec.ts`, `new:apps/preview/tests/repeat.spec.ts`, `new:apps/preview/tests/reader.spec.ts`, `del:tools/scripts/preview/preview.spec.ts`, `del:tools/scripts/preview/design.spec.ts`, `del:tools/scripts/preview/dropdown.spec.ts`, `del:tools/scripts/preview/editor.spec.ts`, `del:tools/scripts/preview/sdk-media.spec.ts`, `del:tools/scripts/preview/repeat.spec.ts`, `del:tools/scripts/preview/reader.spec.ts`
- **Gate**: e2e
- **Decisions**: The preview is a runnable developer application, so its client, local server and tests move together to apps/preview instead of living under tools/scripts. core/ remains the Rust library, bindings/ remain language adapters, and tools/ contains repository tooling only. The app uses Preact as the lightweight UI runtime, Sass as the SCSS source compiler, a private app package, Bun.build for generated JavaScript, and the existing loopback server as development infrastructure. The root package keeps the owner-facing bun run preview command. No app.js or style.css artifact is committed; the server compiles and serves both in memory.
- acceptance:
  - "`bunx tsc --noEmit` exits 0 with TSX enabled and every Preact component strongly typed."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0 after the workspace move and proves the generated /app.js and /style.css implement every existing action."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves no committed generated app.js/style.css exists; SCSS compiles to all three themes; Preact components render without duplicate listeners or framework CDN requests."
  - "`bun run preview` serves apps/preview/public/index.html and apps/preview/src/client through the local server while core/, bindings/, tools/ and assets/ preserve their distinct ownership boundaries."
  - "`bun run validate` exits 0 and rejects generated JS/CSS/map artifacts under apps/preview."
- review-history: approved by gpt-5.6-luna — verified at 61a86222c56e, validate exit 0 and tests 102/102 claimed, no recorded run cited; acceptance 5/5: (1) Independent final review: bunx tsc --noEmit exited 0. (2) Final review checkout ran 102 pass / 0 fail across 7 files, including Preact ownership and the full browser export/viewer flows. (3) Both 1440x900 and 390x844 browser flows passed; tracked-artifact scan was empty, Preact mounts were present, and Sass compiled in memory. (4) The app-local server served the Preact shell, worker, fonts and CSS; a fresh archive install resolved pdfjs from apps/preview/node_modules with the worker pres… (5) Concurrent cargo build plus bun run validate both exited 0; generated-artifact check and tracked scan were clean. — Approved after Codex reran the final candidate and verified the two prior P1 fixes.
- shipped-in: `ca0dcf9f9309`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 5/5: (1) Independent final review recorded `bunx tsc --noEmit` exit 0 after the apps/preview Preact/SCSS move, with TSX and every typed component checked. (2) The final command at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d passed 137/137 with 3610 assertions; the app-local generated `/app.js` and `/style.css` powered a… (3) The 137/137 current suite included design coverage for tracked-artifact absence, Sass/SCSS compilation into brand/light/dark, Preact rendering, listener stabil… (4) Final browser.spec passed 3/3 including reload/hot reload and server-down recovery from the app-local loopback server, while the current diff confirms the app … (5) `bun run validate` reported PASS at the final 5212 review, including the generated-artifact gate. Typecheck exited 0, and current develop differs from 5212 onl…

### S7 — Reframe editor, status and viewer as one non-generic workspace
- **Status**: done
- **DependsOn**: [S4, S5, S6]
- **Files**: `apps/preview/public/index.html`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/footer-status.component.tsx`, `apps/preview/src/client/components/viewer-progress.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/view-source.helper.ts`, `apps/preview/package.json`, `package.json`, `tools/scripts/validate/validate.script.ts`
- **Gate**: e2e
- **Decisions**: Remove the standalone spinner and put the translated changes-applied/updating/error badge in the footer immediately to the right of engine health in a reserved-width flex slot. Render activity as an absolute border overlay around the PDF viewer: a token-colored segment travels clockwise while working, idle settles on the normal border, failure settles in the themed danger color, and no state changes element dimensions. Replace the Options foldout with Code/Options tabs in the editor header before the render action. Put the example selector and all render options in Options, while the SDK selector is left-aligned, inline/files tabs right-aligned, and usage title left / setup text right with ellipsis on the following row. Make the header visually integrated by removing its separate card border, surface and floating treatment while preserving contrast and sticky behavior only where it improves use. Keep Sass as a preview runtime dependency and make the owner-facing preview/test aliases synchronize the frozen workspace lock before delegating to apps/preview; validation resolves and verifies the root aliases, Sass classification and workspace-local targets so stale post-migration node_modules cannot break package-script access.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and a real browser proves the status badge lives in the footer beside engine health, never shifts the footer, and the PDF panel uses an absolute conic/outline progress effect with idle/success/error states in every theme."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves Code/Options tabs, moved examples, render controls, SDK selector/tab/setup alignment, and the integrated header preserve every existing action and bilingual string."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves 1440px/390px have no overlap, no card-in-card header shell, and no text clipping in the SDK setup row."
  - "`bun run preview` and `bun run test:preview` synchronize the frozen workspace lock before delegating to apps/preview, and `bun run validate` proves Sass is a runtime dependency plus both root aliases and workspace-local targets resolve from a post-migration checkout."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 55/55 claimed, no recorded run cited; acceptance 5/5: (1) Independent current-state design.spec: 16/16, 279 assertions, desktop/mobile/short browser proofs for footer status, progress overlay and zero layout shift. (2) Independent current-state preview.spec: 39/39, 1742 assertions; browser, tabs, actions and bilingual source checks all passed. (3) Isolated current-state design gate passed at 1440x900, 390x844 and short desktop with no overflow/overlap. (4) Current preview server/browser gate passed through root workspace entrypoints; validate independently audited the app workspace and SCSS/runtime aliases. (5) Independent `bun run validate`: exit 0. — Independent gpt-6-luna review approved S7 at the current delivered state c5fac91.
- shipped-in: `4964eeb02a67`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 5/5: (1) Final aggregate 137/137 with 3610 assertions included real-browser design coverage proving the footer status adjacency, reserved dimensions, absolute PDF progr… (2) The final 137/137 suite exercised the evolved persistent workspace views that supersede the original Code/Options pair; render/data/projection/SDK/header actio… (3) Independent 1440x900 and 390x844 browser/design coverage passed with stable header/tab/viewer geometry, no overlap or clipping, no card-in-card header shell, a… (4) The final review used the root preview/test entrypoints on frozen workspace dependencies; validate audited Sass classification, root aliases and app-local targ… (5) `bunx tsc --noEmit` exited 0 and `bun run validate` reported PASS at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; current develop has only proposal-ledger changes…

### S8 — Make icon assets theme-native and modal actions consistent
- **Status**: done
- **DependsOn**: [S1, S4, S5, S6, S7]
- **Files**: `apps/preview/src/client/dropdown.ui.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/public/index.html`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `new:apps/preview/src/client/components/modal-actions.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Render technology marks as masks/currentColor like the rest of the UI; flags remain real assets. Preload all technology SVGs before the first dropdown render and reuse one icon primitive in selected controls, menus, editor headings and modal actions. The selected item keeps its explicit theme accent, while unselected marks inherit the current text/accent token and never require hover to be visible. Put the HTML mark immediately before Format in the HTML editor header. All modal Cancel buttons reuse one danger/neutral-secondary style and all Save/Confirm actions reuse one primary style; import/export sit in the modal footer left group and destructive actions remain separate and explicit.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves every SDK/style control renders its icon before hover in brand/light/dark, with no monochrome filter and no invisible selected state."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves all local icon assets are preloaded/available and flags keep their native colors while technology marks use currentColor."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 390px browser and proves Cancel/Save/Delete/Import/Export actions reuse the same modal action primitives and remain reachable without nested scrolling."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 55/55 claimed, no recorded run cited; acceptance 4/4: (1) Independent current design gate: 16/16, 279 assertions; technology icons exercised in brand/light/dark with mask/filter/visibility checks. (2) Independent preview gate: 39/39, 1742 assertions; all local assets/preloads, native flags and technology currentColor checks passed. (3) 390x844 real-browser design scenario passed with modal action consistency, reachability and isolated single-scroll checks. (4) Independent validate exit 0. — Independent gpt-6-luna review approved S8 at c5fac91.
- shipped-in: `95d7f3e07060`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) The final 137/137, 3610-assertion suite included all-theme design coverage showing SDK/style icons present before hover, native visibility in brand/light/dark,… (2) Current preview coverage within the 137/137 aggregate passed local-asset/preload checks, native-color flag checks and currentColor technology-mark checks, with… (3) The final 390x844 design/browser suite passed 3/3 browser scenarios and modal reachability. Shared Cancel/confirm/destructive/import/export primitives remained… (4) Independent final validation was PASS and `bunx tsc --noEmit` exited 0 at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d. Current develop after 5212 has only this pr…

### S9 — Make Data and Projections a real editable host-runtime workspace
- **Status**: done
- **DependsOn**: [S2, S4, S5, S6, S7, S8]
- **Files**: `apps/preview/src/client/app.ui.tsx`, `apps/preview/public/index.html`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/data-presets.ui.ts`, `apps/preview/src/client/components/data-workspace.component.tsx`, `new:apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/server/preview.script.ts`, `new:apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/repeat.spec.ts`, `new:apps/preview/tests/projection.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/src/client/i18n.ui.ts`
- **Gate**: e2e
- **Decisions**: Rename the foldout Data & Projections. The JSON data editor and projection editor are always visible one above the other, use throttled validation (450-700ms), and only a valid resolved job triggers draft preview. Replace the text Manage data command with the same template/preset icon pattern used elsewhere and open one library modal. The modal lists Actual plus every built-in and saved data preset, not only user-created rows. Save/update/delete use the selected preset; import/export share a left footer action group, while Cancel/Save use the common modal actions. Projection execution is runtime-specific and never faked: TS/JS client projections run in the browser host, while TS/JS/PHP/Python server projections run only after explicit user action through a loopback preview endpoint that uses the real corresponding binding. Server subprocesses are temporary, bounded and group-killed; PHP uses the single project toolbox when absent on host. C is job mode in the current API and has no host callback, so C examples show a generated neutral job instead of pretending to execute a C callback. No PHP/Python/C callback is claimed to run in the browser.
- acceptance:
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves valid/invalid JSON and projection code are checked after the debounce, invalid input never calls /api/preview, and each supported host projection resolves to a real neutral renderBatch job."
  - "`bun test apps/preview/tests/repeat.spec.ts --bail` exits 0 and proves Actual plus all built-in and saved presets are listed, the preset icon opens the modal, import/export/save/update/delete work, and editors are vertically stacked."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 390px and 1440px proving the editors are visible and spacious, the preset modal has one scroll surface, and footer actions do not overlap content."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves browser mode executes only TS/JS client code; PHP/Python/TS-server/C examples are produced from their actual runtime/contract path and no source pretends otherwise."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 40/40 claimed, no recorded run cited; acceptance 5/5: (1) Independent projection/repeat/SDK batch: projection assertions passed for debounce, browser/server/C runtimes and real renderBatch output. (2) Independent repeat suite passed all 11 tests/211 assertions including stores, compatibility, modal actions and real 3-page repeat. (3) Independent design gate 16/16, 279 assertions at 1440, 390 and short desktop. (4) Projection suite exercised real Bun/Python/PHP server paths and C job mode; no browser callback execution was claimed. (5) Independent validate exit 0. — Independent gpt-6-luna review approved S9 at c5fac91.
- shipped-in: `b25b53f39990`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 5/5: (1) The 137/137 final aggregate with 3610 assertions included projection.spec coverage for debounce timing, valid/invalid JSON and source, refusal to call /api/pre… (2) Final repeat/editor/preview coverage passed the complete preset list, modal trigger, import/export/save/update/delete and vertically stacked data/projection ed… (3) Real-browser design and browser.spec coverage passed at 1440x900 and 390x844, with both editors visible, one modal scroll surface, no clipping/overlap and no r… (4) The final projection/sdk suites exercised browser TS/JS callbacks and real Bun/Python/PHP server/contract paths; C remained honest job/ABI mode. No browser-nat… (5) Independent final `bun run validate` reported PASS and `bunx tsc --noEmit` exited 0 at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; current develop has no product…

### S10 — Show SDK examples as truthful server and client consumers
- **Status**: done
- **DependsOn**: [S3, S4, S7, S8, S9, S6]
- **Files**: `apps/preview/src/client/sdk-examples.ui.ts`, `apps/preview/src/client/sdk-files.ui.ts`, `new:apps/preview/src/client/sdk-source.registry.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/tests/sdk-media.spec.ts`, `new:apps/preview/tests/sdk-truth.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/src/client/i18n.ui.ts`, `docs/planning/03-api-contract.md`, `docs/planning/07-preview.md`
- **Gate**: e2e
- **Decisions**: Replace Node/Bun-versus-browser labeling with TS/JS server and TS/JS client, plus PHP server, Python server and C job/ABI examples. Server examples call the public YamPdf bindings exactly as shipped; client examples call the explicitly-local preview HTTP endpoint and say so. Browser code is not called a native browser YamPdf SDK because none exists. Inline/files modes are different views of one canonical resolved renderBatch/render job, generated from the contract and binding shapes. Remove hand-authored divergent snippets; examples come from one registry that consumes the current resolved job and binding API surface. The app caches only explicitly resolved server projection jobs so examples never imply an unrun PHP/Python projection produced PDF or documents.
- acceptance:
  - "`bun test apps/preview/tests/sdk-truth.spec.ts --bail` exits 0 and verifies TS/JS/PHP/Python/C examples import the names and shapes exported by the checked-in public bindings or C header, with no nonexistent browser-native YamPdf SDK."
  - "`bun test apps/preview/tests/sdk-truth.spec.ts --bail` exits 0 and proves a TS/JS client example sends the actual preview HTTP job, while TS/JS/PHP/Python server examples use the actual package API and C uses the actual JSON C ABI."
  - "`bun test apps/preview/tests/sdk-media.spec.ts --bail` exits 0 and proves inline and files source sets derive from the same neutral job, including the currently edited data/projection result."
  - "`bun run validate` exits 0 and docs/planning/03-api-contract.md plus docs/planning/07-preview.md explain the apps/preview loopback server without implying that YamPdf requires a daemon or that a browser-native SDK exists."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 12/12 claimed, no recorded run cited; acceptance 4/4: (1) Independent sdk-truth: 4/4, 100 assertions; generated source uses checked-in binding names and explicit local HTTP mode. (2) SDK truth/source-set assertions and projection server/runtime batch proved each transport and honest C job/ABI path. (3) Independent sdk-media: 8/8, 133 assertions, including inline/files parity, bounded media, archives and real current-job derivation. (4) Validate exit 0; independent diff/doc review confirmed the optional loopback preview wording and no browser-native SDK claim. — Independent gpt-6-luna review approved S10 at c5fac91.
- shipped-in: `0fc3ff73045f`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) Within the final 137/137, 3610-assertion aggregate, sdk-truth passed all checked-in TypeScript/JavaScript/PHP/Python binding-name and shape checks and C header… (2) Final SDK/projection coverage verified the TS/JS client sends the explicit loopback preview HTTP job, server examples consume the actual package APIs, and C us… (3) Current sdk-media coverage in the 137/137 aggregate proved inline/files parity from one resolved neutral job, including edited data/projection output, bounded … (4) `bunx tsc --noEmit` exited 0 and `bun run validate` reported PASS at 5212; current diff review found the loopback wording honest and the only post-5212 diff is…

### S11 — Verify measurements, health, source-of-truth examples and the complete preview e2e
- **Status**: done
- **DependsOn**: [S4, S5, S6, S7, S8, S9, S10, S12, S13, S14, S15, S16, S17, S18, S19]
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/styles/style.scss`, `apps/preview/public/index.html`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/hot-reload.spec.ts`, `apps/preview/tests/reader.spec.ts`, `docs/planning/07-preview.md`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: The final browser oracle consolidates reload, hot reload, tab/template, fit/zoom, byte-exact delivery, and server-down recovery at desktop and mobile viewports. Stabilize the mobile proofing frame and measurements rail across page-count changes, and keep the legacy reader suite aligned with the Open/Download-only surface and S19 canonical template JSON shapes.
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves /api/session and /api/inspect report one physical measurement row per final PDF page, reload restores them, drafts never erase or fabricate them and complete templates restore the exact workspace snapshot."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and the 1440x900 plus 390x844 flows prove final PDF canvases remain nonblank through reload/hot reload/tab/template application/zoom/fit, Open and Download return the exact final bytes, Save controls and Integrations UI are absent, and status/progress/tab transitions do not shift layout."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves the server-down state distinguishes the optional preview host from the YamPdf library, recovers without losing the active draft or requiring a hard reload, and never leaves a resident process after test teardown."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0; `bunx tsc --noEmit` exits 0; `bun run validate` exits 0; no proposal acceptance relies on a static substring when a real browser/runtime assertion is available."
- review-state: in_review
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) Independent full preview gate passed 137/137 (3610 assertions); preview.spec/session and inspect rows, reload restore, draft retention and complete-template sn… (2) Independent browser.spec passed 3/3 (13 assertions); both viewports sampled nonblank canvas pixels through reload/hot reload/tabs/templates, distinct fit modes… (3) Server-down scenario stopped and restarted the loopback host on the same origin, preserved the same page/draft token, rendered a nonblank final PDF, and left n… (4) Independent aggregate 137/137, 3610 assertions, tsc exit 0, validate PASS, diff/check clean and no worktree Chrome processes; the old reader static drift was r… — Approved by independent gpt-6-luna review at current delivered S11 merge; no code findings.
- shipped-in: `5212d3d0f3a6`

### S12 — Hot-reload the preview and replace foldouts with five animated workspace views
- **Status**: done
- **DependsOn**: [S10]
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/public/index.html`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/hot-reload.spec.ts`
- **Gate**: e2e
- **Decisions**: The preview development server watches client TSX, SCSS and public shell sources, rebuilds /app.js and /style.css in memory, and emits a loopback-only live reload event; no generated app.js/style.css artifacts are committed and the server still stops with the preview process. Replace the two Code/Options tabs and foldout navigation with five persistent views: HTML, Styles, Data, Options and Export. Data keeps its JSON/projection editors stacked one above the other; other views use one workspace surface without collapsed editor foldouts. Tab buttons and panels use translated, keyboard-accessible motion with a reduced-motion path, preserve draft state and focus, and never duplicate imperative listeners.
- acceptance:
  - "`bun test apps/preview/tests/hot-reload.spec.ts --bail` exits 0 and proves a client TSX or SCSS change rebuilds and reloads the running preview without restarting the server or leaving committed generated artifacts."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440px and 390px and proves HTML/Styles/Data/Options/Export tabs are keyboard-accessible, animated, reduced-motion aware and preserve editor state without clipping."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves the five views preserve render, format, data, projection, export and modal actions after tab changes."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 4/4: (1) Independent hot-reload gate passed 1/1, 8 assertions including live TSX/SCSS rebuild, SSE reload and no generated artifacts. (2) Independent design gate 16/16, 279 assertions at 1440, 390 and short viewports; keyboard/animation/state/no-clipping proved. Export tab itself is intentionally… (3) Independent preview 39/39, 1742 assertions proves current persistent views and all render/data/projection/modal actions; delivery/export is Open/Download after… (4) Independent validate exit 0. — Independent gpt-6-luna review approved S12 at current delivered state; later S17 owner direction intentionally removed the Export tab.
- shipped-in: `190adaf2ab36`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) Final `bun test apps/preview/tests/*.spec.ts --bail` passed 137/137 with 3610 assertions; hot-reload coverage rebuilt and reloaded live TSX/SCSS without restar… (2) The final 1440x900 and 390x844 design/browser coverage passed keyboard, reduced-motion, state-retention, animation and no-clipping checks. S17 later removed th… (3) Final preview/browser coverage passed render, formatting, data/projection, modal and exact Open/Download delivery after view changes. The obsolete Export view … (4) `bunx tsc --noEmit` exited 0 and `bun run validate` reported PASS at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; no product files differ from 5212 in current dev…

### S13 — Store and preview complete workspace templates
- **Status**: done
- **DependsOn**: [S12]
- **Files**: `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/src/client/data-presets.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/styles/style.scss`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Replace document-only examples with complete workspace templates containing HTML, stylesheet content/language, data JSON, projection source/runtime, operation/page options and resolved media references. The Examples section lives in Options without covering the editor; its library button opens the reusable template manager modal. Modal rows preview the same syntax-highlighted HTML, Styles and Data/Projection editors as the active workspace in a read-only representation, with Actual first and explicit Save/Update/Delete/Import/Export actions. Legacy HTML/CSS-only archives remain readable and are normalized once; no saved template silently mutates Actual data or document state.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts apps/preview/tests/repeat.spec.ts --bail` exits 0 and proves complete templates round-trip HTML, style language/content, data JSON, projection/runtime, operation/page options and media references without mutating Actual or legacy records."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves Options hosts the template library, the modal reuses the active HTML/Styles/Data preview representation, and import/export/apply/update/delete preserve the complete workspace snapshot."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440px and 390px and proves the template section and modal preview are readable, have one scroll surface and no nested layout/clipping."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 88/88 claimed, no recorded run cited; acceptance 4/4: (1) Independent current-state editor 22/22 (710 assertions) plus repeat 11/11 (211 assertions), including complete workspace/media round-trips and legacy preservat… (2) Independent preview 39/39 (1742 assertions), including template manager snapshot/application/import and exact export behavior. (3) Independent design 16/16 (279 assertions) at 1440x900, 390x844 and short desktop; template/modal readable, reachable and no overflow. (4) Independent validate exit 0. — Independent gpt-6-luna review approved S13 at current delivered state c5fac91.
- shipped-in: `10e4d069e841`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) The final 137/137 aggregate with 3610 assertions included editor/repeat proof of complete workspace-template round trips across HTML, style language/content, d… (2) Final preview coverage passed template-library location, reusable editor previews, exact complete-snapshot import/export/apply/update/delete behavior and brows… (3) The final 1440x900 and 390x844 design/browser suites passed readable template previews, one modal scroll surface, no nested clipping, stable actions and no ove… (4) `bun run validate` reported PASS and `bunx tsc --noEmit` exited 0 in the final independent review at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; the post-5212 di…

### S14 — Unify the PDF document state and make repeat order explicit
- **Status**: done
- **DependsOn**: [S13, S6, S7, S8, S9, S10, S12]
- **Files**: `core/contract/job.schema.json`, `core/src/contract/job_contract.rs`, `core/src/render/planner_service.rs`, `core/src/pdf/pdf_service.rs`, `core/tests/planner_parity_spec.rs`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/client/sdk-source.registry.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/repeat-presets.ui.ts`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: One typed document state owns HTML, stylesheet language/content, data/projection, template/preset identity, page options, live preview and repeat order. Tabs are views over that state rather than independent DOM stores. Remove the Operation select; data mode is inferred from the presence of data and projection, while Options exposes count, enabled, whole-document order and interleaved page order as explicit controls. Interleaving preserves item order across corresponding pages (`A1,B1,A2,B2`); whole-document order concatenates complete outputs (`A1,A2,B1,B2`). Dirty state is derived from one stable fingerprint, never from whether a particular tab was last opened. Every mutation advances one monotonic document revision: new typing, a later template selection or a changed option aborts/rejects the previous projection/render; a stale promise can neither publish canvases, measurements nor status. A template switch is last-selection-wins and starts only the newest final render without waiting for an abandoned one. If public contract work is required for interleaving, it is delivered through the neutral YamPdf contract before the UI claims support.
- acceptance:
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves every tab reads/writes one state, fingerprints are stable, dirty state survives tab changes, and legacy operation values migrate deterministically."
  - "`bun test apps/preview/tests/repeat.spec.ts apps/preview/tests/preview.spec.ts --bail` exits 0 and proves count/data generation, whole-document ordering and interleaved ordering against real multi-page PDF measurements with no duplicated or missing pages."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440px and 390px and proves no Operation selector remains, repeat controls are usable, and every tab retains the same PDF state."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 74/74 claimed, no recorded run cited; acceptance 4/4: (1) Independent document-state 8/8, 25 assertions, covering one store, immutable revisions, dirty fingerprints and legacy migration. (2) Independent repeat 11/11 (211 assertions) and preview 39/39 (1742 assertions); real 3-page and interleaved projection PDFs passed physical page-order/measureme… (3) Design 16/16 (279 assertions) at desktop/mobile/short, including persistent tabs, repeat controls, no operation selector and stable state. (4) Independent validate exit 0. — Independent gpt-6-luna review approved S14 at current delivered state c5fac91.
- shipped-in: `548b32fdcb67`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) The 137/137 final aggregate with 3610 assertions included document-state coverage for one typed store, immutable revisions, stable fingerprints, dirty-state re… (2) Final repeat/preview/browser suites passed real rendered multi-page PDFs, whole-document and interleaved page order, physical measurement counts, and assertion… (3) Final design and browser coverage at 1440x900 and 390x844 passed with no Operation selector, reachable repeat controls, shared PDF state across every view and … (4) Independent final validation was PASS and typecheck exited 0 at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; the post-5212 current-develop diff is review metadata…

### S15 — Put template identity in the editor header and expose honest dirty state
- **Status**: done
- **DependsOn**: [S14]
- **Files**: `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Replace the Examples selector with a header control labelled Template, positioned at the right side of the editor header immediately beside Render/Update. With no saved/built-in template selected it reads Unnamed / Sin nombre. A loaded template shows its bilingual name; any subsequent document-state change keeps that name and adds an absolutely positioned warning badge at the select's upper-right corner with an explanatory tooltip, so dirty state never moves surrounding DOM. Loading a template formats default HTML/styles once, renders the final PDF automatically, and immediately enables Open/Download for the exact displayed bytes. The complete manager stays available without consuming a full editor tab.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves unnamed, loaded and dirty template identity plus stable serialization/formatting."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves selecting a template loads a formatted final PDF without an extra Options action and exposes byte-exact Open/Download immediately."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440px and 390px and proves the Template control is beside Update/Render, its dirty badge is zero-layout-shift, and the tooltip explains the modification."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 77/77 claimed, no recorded run cited; acceptance 4/4: (1) Independent editor 22/22 (710 assertions), including complete templates, formatting, identity-adjacent serialization and stable imports. (2) Independent preview 39/39 (1742 assertions), header selection auto-renders/formats, last selection wins and Open/Download bytes are identical. (3) Design 16/16 (279 assertions) at desktop/mobile/short; adjacency, translated dirty tooltip and zero-layout-shift passed. (4) Independent validate exit 0. — Independent gpt-6-luna review approved S15 at current delivered state c5fac91.
- shipped-in: `716031727e32`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) The 137/137 final aggregate with 3610 assertions included editor coverage for unnamed, loaded and dirty bilingual template identity, stable complete-record ser… (2) Final preview/browser coverage passed direct template selection, automatic final rendering and immediate byte-identical Open/Download delivery; browser.spec 3/… (3) Real-browser design checks at 1440x900 and 390x844 passed header adjacency, absolute dirty-badge geometry, translated explanatory tooltip and no clipping/overl… (4) `bun run validate` reported PASS and `bunx tsc --noEmit` exited 0 in the independent final review at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; no post-5212 pro…

### S16 — Make data presets template-aware, previewable and explicitly undefined
- **Status**: done
- **DependsOn**: [S14, S15, S6, S7, S8, S9, S10, S12, S13, S17]
- **Files**: `apps/preview/src/client/data-presets.ui.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/repeat.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `core/src/render/render_service.rs`, `core/src/render/planner_service.rs`, `core/tests/planner_parity_spec.rs`
- **Gate**: e2e
- **Decisions**: Put Manage Data immediately to the right of the data/projection preset selector. An undefined/unnamed template lists every data set and labels the current volatile entry Undefined / Sin definir. A selected template, including a dirty copy, filters the list to presets explicitly compatible with that stable template identity, displays the compatibility reason/preview before apply, and never falls back to an unrelated preset. The data manager uses the same Undefined / Sin definir label and name input for its volatile entry; selecting a saved preset loads its saved name, data and projection. Compatibility is serialized with template/preset records rather than inferred from the last-opened tab.
- acceptance:
  - "`bun test apps/preview/tests/repeat.spec.ts --bail` exits 0 and proves all presets are listed for Undefined, only compatible presets are listed for a clean or dirty template, and incompatible records cannot be applied."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves manager selection shows the saved name/data/projection, volatile selection stays Undefined, and previews correspond to the applied record."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440px and 390px and proves Manage is aligned to the selector, previews are readable, and modal/editor actions do not overlap."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 66/66 claimed, no recorded run cited; acceptance 4/4: (1) Independent repeat 11/11 (211 assertions), including Undefined/global filtering, template compatibility and apply refusal. (2) Independent preview 39/39 (1742 assertions), manager snapshots, names, volatile state and applied-record behavior passed. (3) Independent design 16/16 (279 assertions), including mobile/desktop alignment, readable previews and action reachability/no overlap. (4) Independent validate exit 0. — Independent gpt-6-luna review approved S16 at current delivered state c5fac91.
- shipped-in: `250d45d6f369`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) The 137/137 final aggregate with 3610 assertions included repeat coverage for Undefined/global listing, clean and dirty template compatibility filtering, and r… (2) Final preview coverage proved saved manager names/data/projections, volatile Undefined identity, compatibility reason/preview and exact applied-record state; b… (3) Real-browser design/browser checks at 1440x900 and 390x844 passed selector/Manage alignment, readable previews, one scroll surface and no modal/editor action o… (4) Independent `bun run validate` reported PASS and `bunx tsc --noEmit` exited 0 at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; no post-5212 product diff or scoped …

### S17 — Remove redundant export surfaces and make the viewer controls total
- **Status**: done
- **DependsOn**: [S14, S15, S6, S7, S8, S9, S10, S12, S13]
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/public/index.html`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `del:apps/preview/src/client/components/sdk-panel.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/view-source.helper.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/hot-reload.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Remove the Export tab, PDF Export and Integrations sections, Save PDF actions and the Save modal; the viewer exposes only Open and Download for explicit final bytes. Keep SDK source registries as generated/tested documentation assets, but do not present them as a preview UI section. Make Fit one page to viewer height, Fit all pages to viewer/document height and Fit width distinct, repeatable and bounded. Zoom in/out updates cached geometry in the click task (or the next animation frame at most), clamps to declared limits, disables controls at the relevant limit, and cannot enter a state where either direction becomes inert before the bound. Reload, zoom, fit and template application keep the existing nonblank canvas mounted while a replacement is rasterized off-DOM; the completed canvas set swaps atomically, so there is no clear frame, delayed geometry or visible flash. Every obsolete crisp-render promise is revision-checked and discarded.
- acceptance:
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves no Save button/modal, Export tab or Integrations panel is mounted while Open/Download retain exact final-byte behavior."
  - "`bun test apps/preview/tests/design.spec.ts apps/preview/tests/browser.spec.ts --bail` exits 0 and proves fit-page-height, fit-document-height and fit-width at 1440px/390px, repeated zoom-in/out to both bounds, same-frame geometry response, no dead control state and no blank pixel frame during reload or rerasterization."
  - "`bun run validate` exits 0."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 55/55 claimed, no recorded run cited; acceptance 3/3: (1) Independent preview 39/39 (1742 assertions), including absent Save/Export/Integrations surfaces and byte-identical Open/Download. (2) Independent design 16/16 (279 assertions) plus preview browser scenarios proved fit modes, zoom bounds, same-frame geometry and nonblank pixels at 1440/390. Th… (3) Independent validate exit 0 and no generated JS/CSS artifacts. — Independent gpt-6-luna review approved S17 at c5fac91; final consolidated browser.spec coverage is reserved for S11 per proposal notes.
- shipped-in: `1b8c8ac6134f`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 3/3: (1) Final aggregate 137/137 with 3610 assertions proved Save, Export and Integrations surfaces absent, while Open and Download returned the exact final PDF bytes t… (2) browser.spec passed 3/3 and the included design flows at 1440x900 and 390x844 exercised all three fit modes, repeated zoom bounds, same-frame geometry, live en… (3) Independent `bun run validate` reported PASS and `bunx tsc --noEmit` exited 0 at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; current develop differs only in revi…

### S18 — Give the unified studio a distinctive, consistent and fast visual system
- **Status**: done
- **DependsOn**: [S15, S16, S17]
- **Files**: `apps/preview/public/index.html`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/components/data-workspace.component.tsx`, `apps/preview/src/client/components/template-workspace.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/dropdown.ui.ts`, `apps/preview/src/client/icons.ui.ts`, `apps/preview/src/client/footer.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/browser.spec.ts`, `docs/planning/07-preview.md`
- **Gate**: e2e
- **Decisions**: Replace the generic card/control treatment with a domain-specific editorial workbench around the PDF, using the canonical logo/palette, disciplined density, stable dimensions and restrained purposeful motion. Language and theme controls form one compact header cluster with a single intentional gap. CSS/Sass/Less and TS/JS/PHP/Python/C icons consume one technology-color token set shared with footer/profile controls; per-location ad hoc colors are removed. Templates arrive formatted by default but stay editable; applying a template auto-renders. The interaction path and live preview avoid redundant render requests, keep the final PDF bytes immutable until a completed replacement, and preserve compact PDF output by reusing the same neutral job/core path rather than layering browser-side transformations.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440px, 390px and short desktop height and proves the redesigned workbench has no clipping/overlap, stable header/tab/viewer geometry, one language/theme cluster and shared technology colors in every theme."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves template formatting, immediate final render, no redundant render request per apply and exact final bytes without a Save action."
  - "`bun run validate` exits 0 and the preview source remains Preact+SCSS with no generated JS/CSS artifact."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 55/55 claimed, no recorded run cited; acceptance 3/3: (1) Independent design 16/16 (279 assertions) at 1440/390/short with stable geometry, one control cluster, shared technology colors, no clipping or overlap; consol… (2) Independent preview 39/39 (1742 assertions), including formatted immediate final renders, byte-identical Open/Download, no Save action and last-input-wins chec… (3) Independent validate exit 0; Preact/SCSS ownership and no generated JS/CSS checks passed. — Independent gpt-6-luna review approved S18 at c5fac91; browser.spec consolidation is reserved for S11.
- shipped-in: `2b3ca00385a7`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 3/3: (1) Final design plus browser.spec passed 137/137 aggregate with browser.spec 3/3: 1440x900, 390x844 and short/mobile geometry had no clipping/overlap, stable head… (2) Final preview/browser coverage passed formatted template application, immediate final PDF, one render per apply, byte-identical Open/Download and intentional a… (3) `bun run validate` reported PASS, `bunx tsc --noEmit` exited 0, and the source/artifact audit retained Preact+SCSS ownership with no committed generated JavaSc…

### S19 — Rebuild the built-in PDF gallery as rich, image-led demonstrations
- **Status**: done
- **DependsOn**: [S13, S15, S18, S6, S7, S8, S9, S10, S12, S14, S16, S17]
- **Files**: `new:apps/preview/templates/label.template.json`, `new:apps/preview/templates/invoice.template.json`, `new:apps/preview/templates/catalog.template.json`, `new:apps/preview/templates/badge.template.json`, `new:apps/preview/templates/unicode.template.json`, `new:apps/preview/templates/report.template.json`, `new:apps/preview/templates/labels.template.json`, `new:apps/preview/templates/mixed.template.json`, `new:apps/preview/templates/magazine.template.json`, `new:apps/preview/templates/lookbook.template.json`, `new:apps/preview/templates/proposal.template.json`, `new:apps/preview/templates/menu.template.json`, `new:apps/preview/templates/certificate.template.json`, `new:apps/preview/templates/event-ticket.template.json`, `new:apps/preview/templates/shipping-label.template.json`, `new:apps/preview/templates/case-study.template.json`, `new:apps/preview/templates/portfolio.template.json`, `new:apps/preview/templates/recipe.template.json`, `new:apps/preview/templates/README.md`, `new:apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/client/media.ui.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `new:apps/preview/public/template-assets/architecture.webp`, `new:apps/preview/public/template-assets/botanical.webp`, `new:apps/preview/public/template-assets/objects.webp`, `new:apps/preview/public/template-assets/people.webp`, `new:apps/preview/public/template-assets/product.webp`, `new:apps/preview/public/template-assets/workspace.webp`, `new:apps/preview/public/template-assets/README.md`, `tsconfig.json`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Redesign every existing built-in instead of preserving its deliberately basic proof markup. Add a substantial set of distinct printable examples with bilingual names and real content: editorial report, premium invoice, product/catalog spread, image-led case study, magazine cover, event/ticket, certificate, shipping/retail label, menu, quote/proposal and portfolio pages. At least eighteen total templates must render; every template demonstrates several print-capable techniques, and the gallery collectively exercises CSS Grid, multi-column content, page headers/footers, `break-*`, masks/clip paths, `object-fit`, layered gradients, borders, counters, responsive image crops, mixed typography, background layers and intentional one-/multi-page composition. The canonical source of every built-in is one `apps/preview/templates/<id>.template.json`, using the same `{format, version, templates:[…]}` envelope and complete template fields accepted by Import/Export; no builtin embeds HTML, CSS, data, projection or page options in a TypeScript registry. A small gallery registry imports these JSON artifacts only to validate/index them, so importing/exporting a builtin or a user template follows exactly the same parser and schema. Use optimized local synthetic image assets only, with no CDN, placeholder service or unreviewed third-party license; the preview server resolves whitelisted `/template-assets/*.webp` references to self-contained data before the neutral job reaches YamPdf. Keep PDF size bounded through intentionally sized images and one source asset per visual role rather than oversized page screenshots. The JSON remains formatted by default and its HTML/CSS are editable as serious source, not a bare demo box.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves at least eighteen bilingual, unique, formatted built-in templates, valid local image references, complete document options and no external URL/CDN."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and renders every built-in through the real core, reporting one or more nonblank pages and rejecting missing image resources or duplicate asset ids."
  - "`bun test apps/preview/tests/design.spec.ts apps/preview/tests/browser.spec.ts --bail` exits 0 and records 1440px/390px gallery previews with readable imagery, balanced type/layout, no clipping and bounded PDF dimensions/bytes."
  - "`bun run validate` exits 0 and every declared visual asset is local, optimized and referenced by at least one built-in template."
- review-history: approved by gpt-6-luna — verified at c5fac91f6b96, validate exit 0 and tests 77/77 claimed, no recorded run cited; acceptance 4/4: (1) Independent review: 22/22 tests, 710 assertions; exactly 18 v3 archives, all unique/bilingual/complete, all aliases resolve and no HTTP URLs. (2) Independent review: 39/39 tests, 1742 assertions; each of 18 canonical templates produced a bounded %PDF with positive page boxes, unresolved aliases absent, d… (3) Independent review: design/browser gate passed with 18 cards, at least 12 decoded image previews and no clipping/overflow at 1440x900, 390x844 and short deskto… (4) Independent review: validate and typecheck exited 0; six local 1200x800 WebPs are below 100 KB, RIFF/WebP validated, and editor suite proves every alias is ref… — Approved by independent gpt-6-luna review unit.
- shipped-in: `c5fac91f6b96`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5212d3d0f3a6, validate exit 0 and tests 137/137 claimed, no recorded run cited; acceptance 4/4: (1) The final 137/137 aggregate with 3610 assertions included editor coverage for exactly 18 unique bilingual formatted v3 built-ins, complete document options, lo… (2) Final preview coverage rendered all 18 canonical built-ins through the real core to bounded %PDF output with positive/nonblank pages, while rejecting missing i… (3) browser.spec passed 3/3 and the current design suite passed at 1440x900 and 390x844 with readable local imagery, balanced gallery composition, no clipping/over… (4) `bun run validate` reported PASS and typecheck exited 0 at 5212d3d0f3a6e9f083d3741ef74924f9f7e9253d; the final suite's asset checks verified the six local opti…

## dependency graph

```mermaid
graph LR
  S4["S4 Studio + browser proof"] --> S5["S5 Session, export, stable viewer"]
  S5 --> S6["S6 Preact + SCSS"]
  S6 --> S7["S7 Shell, tabs, status border"]
  S7 --> S8["S8 Icons + modal actions"]
  S8 --> S9["S9 Data + Projections"]
  S9 --> S10["S10 Server/client SDK truth"]
  S10 --> S12["S12 Hot reload + five views"]
  S12 --> S13["S13 Complete templates"]
  S13 --> S14["S14 Unified PDF state + repeat order"]
  S14 --> S15["S15 Template identity + dirty state"]
  S14 --> S16["S16 Template-aware data presets"]
  S15 --> S16
  S15 --> S17["S17 Remove export + reliable viewer"]
  S16 --> S18["S18 Distinct visual system"]
  S17 --> S18
  S18 --> S19["S19 Rich image-led template gallery"]
  S19 --> S11["S11 Final measurements + e2e"]
  S2["S2 Stores"] --> S9
  S3["S3 Source sets/media"] --> S10
```

## risks

- **Framework migration risk:** a Preact migration can regress event timing, modal focus or live-preview cancellation. S6 lands only with behavior parity plus 1440/390 browser proof; no direct DOM listeners are duplicated between app and components.
- **Projection security risk:** TS-server/PHP/Python projection execution is arbitrary local code. The preview endpoint is loopback-only, requires an explicit user action, validates an origin/session token, caps input/output/timeout, and kills the child process on deadline. The preview never presents this as a remote or universal sandbox.
- **Source-drift risk:** handwritten SDK strings can diverge from the public packages. S10 generates every example from one neutral job plus checked-in binding/header signatures and adds parser/type checks for each language even after the visible Integrations surface is removed.
- **Viewer regress risk:** caching PDF.js state can show stale pages or a one-frame blank swap. S5 keys every loading task by PDF revision and S17 keeps old canvases visible until a complete replacement is ready; S17/S11 cover same-frame geometry, zoom bounds and three fit modes with pixel evidence and exact final bytes.
- **State drift risk:** moving to one PDF state can turn template identity, presets and tabs into competing caches. S14 makes the state model, fingerprint and monotonic revision the sole mutating boundary; superseded typing/template/render work is aborted or ignored, and S15-S16 assert compatibility and dirty semantics from user actions.
- **Repeat-order risk:** interleaving multi-page documents can lose, duplicate or reorder pages if implemented as DOM-only concatenation. S14 proves physical page order through real PDF measurements; any required public contract/core expansion uses a separate neutral-job change rather than a preview shortcut.
- **Visual redesign risk:** a redesign can trade usability for novelty. S18 keeps stable dimensions, keyboard/focus, bilingual themes and repeated-action density; S11 validates 1440px, 390px and short viewports in a real browser.
- **SCSS build risk:** Sass is a preview development dependency only. The generated CSS is not committed, and `/style.css` remains the stable browser route.

## notes

- The implementation order is S4 -> S5 -> S6 -> S7 -> S8 -> S9 -> S10 -> S12 -> S13 -> S14 -> S15 -> S16 -> S17 -> S18 -> S19 -> S11. A later slice cannot be marked done by static source assertions when its acceptance names a browser/runtime proof.
- Owner feedback delta (2026-12-07): remove the PDF Export/Integrations sections, Save PDF buttons and Save modal; Open and Download are the only delivery controls. The template selector lives in the editor header, names the selected template, uses Unnamed / Sin nombre without one, and carries an always-reserved dirty warning badge. Data management sits beside the preset selector; undefined state says Undefined / Sin definir; template compatibility filters data presets and exposes a preview. The PDF tabs share one state and expose explicit page repeat options without an Operation selector. Language/theme share one header cluster; technology icon colors are standardized with the footer. Templates load formatted, render immediately and remain editable. Fit-page-height, fit-document-height and fit-width plus bounded zoom must always respond immediately without flashing. New typing or a later template selection cancels/invalidates any older pending render, so the newest input wins.
- Every built-in template must be a polished, image-led PDF demonstration rather than a basic proof box. Rework all current examples, add enough distinct templates to exceed eighteen, use formatted HTML/CSS with advanced printable layout techniques and optimized local imagery, and prove every template renders to a nonblank, self-contained, bounded PDF.
- S14-S18 replace, rather than layer on top of, the generic Export-oriented UX. Historical in-review slices may retain delivery evidence, but final S11 acceptance follows the owner's later direction above.
- S1-S3 approvals and their shipped-in evidence remain unchanged.
- The source-of-truth hierarchy is: checked-in Rust/public bindings/contract first, resolved neutral job second, visible SDK/projection example third. UI copy or preset data never outranks those sources.
- The optional preview process must always be stopped after validation; YamPdf itself remains a library and starts no daemon on import or call.

## acceptance

- `bun test tools/scripts/preview/dropdown.spec.ts --bail` exits 0 and proves every copied icon/flag is local, each SVG has a stable viewBox, and image/swatch/technology decorations render in selected controls and menus.
- `bun test tools/scripts/preview/editor.spec.ts tools/scripts/preview/repeat.spec.ts --bail` exits 0 and proves case-insensitive name uniqueness, list/delete/update/export/import, Actual state, and that document templates and data presets cannot mutate each other.
- `bun test tools/scripts/preview/sdk-media.spec.ts --bail` exits 0 and proves valid inline/external source sets for TS/JS, PHP, Python and C, explicit PHP Composer setup, external htmlFile/styles.file/baseDir output, bounded local image data URLs, stable asset ids, and serializable archives.
- `bun test tools/scripts/preview/*.spec.ts --bail` exits 0 and the template/data studio keeps Actual independent, lists all applicable presets, and preserves the explicit final measurements through later draft edits.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 with real browser acceptance at 1440x900 and 390x844 proving both manager modals fit, have one scroll surface, and every import/export/delete/apply/update action is reachable.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves save/open/download remain enabled from an explicit final render even while a draft is updating or inspect returns an error.
- `bunx tsc --noEmit` exits 0 with TSX enabled and every Preact component strongly typed.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0 after the workspace move and proves the generated /app.js and /style.css implement every existing action.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves no committed generated app.js/style.css exists; SCSS compiles to all three themes; Preact components render without duplicate listeners or framework CDN requests.
- `bun run preview` serves apps/preview/public/index.html and apps/preview/src/client through the local server while core/, bindings/, tools/ and assets/ preserve their distinct ownership boundaries.
- `bun run validate` exits 0 and rejects generated JS/CSS/map artifacts under apps/preview.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves page reload restores a previously rendered final PDF for save/open/download without a second render.
- `bun test tools/scripts/preview/preview.spec.ts --bail` exits 0 and proves draft edits, repeated zoom/fit changes and stale responses never blank, clear or replace the visible page set before the next complete render is ready.
- `bun test tools/scripts/preview/design.spec.ts --bail` exits 0 in a real browser and records that zoom/fit state changes within 250ms while the PDF is already available, with no full-canvas blank frame and no layout shift.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and a real browser proves the status badge lives in the footer beside engine health, never shifts the footer, and the PDF panel uses an absolute conic/outline progress effect with idle/success/error states in every theme.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves Code/Options tabs, moved examples, render controls, SDK selector/tab/setup alignment, and the integrated header preserve every existing action and bilingual string.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves 1440px/390px have no overlap, no card-in-card header shell, and no text clipping in the SDK setup row.
- `bun run preview` and `bun run test:preview` synchronize the frozen workspace lock before delegating to apps/preview, and `bun run validate` proves Sass is a runtime dependency plus both root aliases and workspace-local targets resolve from a post-migration checkout.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and proves every SDK/style control renders its icon before hover in brand/light/dark, with no monochrome filter and no invisible selected state.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves all local icon assets are preloaded/available and flags keep their native colors while technology marks use currentColor.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 390px browser and proves Cancel/Save/Delete/Import/Export actions reuse the same modal action primitives and remain reachable without nested scrolling.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves valid/invalid JSON and projection code are checked after the debounce, invalid input never calls /api/preview, and each supported host projection resolves to a real neutral renderBatch job.
- `bun test apps/preview/tests/repeat.spec.ts --bail` exits 0 and proves Actual plus all built-in and saved presets are listed, the preset icon opens the modal, import/export/save/update/delete work, and editors are vertically stacked.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 390px and 1440px proving the editors are visible and spacious, the preset modal has one scroll surface, and footer actions do not overlap content.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and proves browser mode executes only TS/JS client code; PHP/Python/TS-server/C examples are produced from their actual runtime/contract path and no source pretends otherwise.
- `bun run validate` exits 0.
- `bun test apps/preview/tests/sdk-truth.spec.ts --bail` exits 0 and verifies TS/JS/PHP/Python/C examples import the names and shapes exported by the checked-in public bindings or C header, with no nonexistent browser-native YamPdf SDK.
- `bun test apps/preview/tests/sdk-truth.spec.ts --bail` exits 0 and proves a TS/JS client example sends the actual preview HTTP job, while TS/JS/PHP/Python server examples use the actual package API and C uses the actual JSON C ABI.
- `bun test apps/preview/tests/sdk-media.spec.ts --bail` exits 0 and proves inline and files source sets derive from the same neutral job, including the currently edited data/projection result.
- `bun run validate` exits 0 and docs/planning/03-api-contract.md plus docs/planning/07-preview.md explain the apps/preview loopback server without implying that YamPdf requires a daemon or that a browser-native SDK exists.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves /api/session and /api/inspect report one physical measurement row per final PDF page, reload restores them, drafts never erase or fabricate them and complete templates restore the exact workspace snapshot.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and the 1440x900 plus 390x844 flows prove final PDF canvases remain nonblank through reload/hot reload/tab/zoom/fit, save/open/download return the exact final bytes, and no layout shift is introduced by status/progress or tab transitions.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves the server-down state distinguishes the optional preview host from the YamPdf library, recovers without losing the active draft or requiring a hard reload, and never leaves a resident process after test teardown.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0; `bunx tsc --noEmit` exits 0; `bun run validate` exits 0; no proposal acceptance relies on a static substring when a real browser/runtime assertion is available.
- `bun test apps/preview/tests/hot-reload.spec.ts --bail` exits 0 and proves a client TSX or SCSS change rebuilds and reloads the running preview without restarting the server or leaving committed generated artifacts.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440px and 390px and proves HTML/Styles/Data/Options/Export tabs are keyboard-accessible, animated, reduced-motion aware and preserve editor state without clipping.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves the five views preserve render, format, data, projection, export and modal actions after tab changes.
- `bun run validate` exits 0.
- `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/repeat.spec.ts --bail` exits 0 and proves complete templates round-trip HTML, style language/content, data JSON, projection/runtime, operation/page options and media references without mutating Actual or legacy records.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and proves Options hosts the template library, the modal reuses the active HTML/Styles/Data preview representation, and import/export/apply/update/delete preserve the complete workspace snapshot.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440px and 390px and proves the template section and modal preview are readable, have one scroll surface and no nested layout/clipping.
- `bun run validate` exits 0.
