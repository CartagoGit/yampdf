---
id: f-4f76e795
title: "Make the preview's large-image fidelity and source truth measurable and visible without covering the PDF"
kind: feat
status: in-progress
type: proposal
track: preview
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T19:14:33.876Z
---

# f-4f76e795 — Make the preview's large-image fidelity and source truth measurable and visible without covering the PDF

## goal

Make large images remain sharp in the final PDF and preview while the preview records auditable source, print, raster-density, provenance, checksum and pixel-fidelity evidence; move measurements into a lateral collapsible panel; surface exact safe compiler and diagnostic reasons; generate separate-file source without job.json; and preserve exact final bytes, duration, prior final PDF and prior Summary when a later attempt fails.

## why

Delivered preview work now keeps final PDF bytes, duration and a compact page-measurement model, but direct owner feedback identifies four remaining source-of-truth gaps. A 1200 by 800 image printed at large physical dimensions can look visibly pixelated even when the PDF is otherwise valid. The measurement rail overlays the right edge of the PDF. A stylesheet change can still end as the generic Changes not applied status instead of the real safe compiler or diagnostic reason. Separate-files Summary still emits job.json and flattens every style to styles.css, so selected SCSS, Sass and Less source is not represented and the generated entrypoint reconstructs a transport file rather than the resolved document files. This proposal closes those deltas after f-211de3b3 and f-6375732e without changing the public render API or duplicating the core in the preview.

## why this design

- The render engine is the only authority for natural image decode, print-media layout and the final PDF image graph. S2 observes those values there instead of reparsing CSS or inferring pixels from the editor DOM.
- Fidelity evidence is auxiliary to the PDF payload. Public render calls keep returning PDF bytes, while the preview consumes optional worker-frame metadata and joins it to the exact staged publication.
- One immutable publication owns PDF bytes, page geometry, duration, image evidence, selected style source and Summary reconstruction input. That boundary is how an error can report its exact cause without replacing the last successful result.
- The lateral panel is a layout participant. Keeping the PDF and evidence in separate grid tracks makes non-overlap an executable browser property at desktop and mobile sizes.
- Separate-file source is generated from a deterministic externalization of the final job. The entrypoint owns the neutral manifest in code and reads the actual document, selected style and optional data files; no transport-only job.json is needed.

## architecture

- **Core fidelity:** `core/src/pdf/image_dedup_service.rs` preserves image dimensions and accepts only quality-gated re-encodings; the render/worker path adds internal evidence without changing public PDF bytes.
- **Render evidence:** the CDP session records post-layout source and print dimensions plus checksums. The planner correlates those observations with the optimized PDF image graph and emits an internal report beside the worker PDF frame.
- **Final session:** the preview server stages bytes, inspect geometry, duration, selected source and evidence under one token. Commit publishes the complete snapshot once; every failure leaves the previous snapshot intact.
- **Client truth model:** one final document publication supplies measurement rows, fidelity rows and Summary generation. Draft preview state may change the canvas, but cannot mutate the last committed publication.
- **Summary source:** selected source retains CSS/SCSS/Sass/Less identity while the neutral job retains compiled CSS. Separate-file entrypoints read `document.html`, the exact style extension and optional `data.json`, then construct the same neutral job in each supported language.
- **Panel UX:** a Preact-owned explicit toggle controls a real lateral or stacked evidence region in all three themes. The transition is accessible and respects reduced motion.

## decisions

- The measured budget is `625000` final PDF bytes for the canonical report, matching 25 percent of the recorded 2,500,000-byte baseline.
- Large-image pixel quality is proved by decoded-pixel PSNR of at least 40 dB and by unchanged embedded dimensions; a byte reduction cannot justify either a density decrease or visible pixelation.
- Evidence records source dimensions, printed CSS dimensions, PDF/point dimensions, target and effective raster density, stable SHA-256 provenance, embedded dimensions and pixel fidelity for every measured image placement.
- The prior final PDF and prior Summary remain independently readable until one newer final publication passes generation, evidence staging, viewer preparation and session commit.
- `job.json` is prohibited from separate-files Summary. The selected style extension and non-empty source are represented exactly.
- Browser `File`/`Blob` semantics, when relevant to future upload work, remain preview-local; no browser-native SDK input is implied by this proposal.

## non-goals

- Do not add a browser-native YamPdf SDK, a mandatory preview service, remote document upload, telemetry or automatic file capture.
- Do not add a CSS engine or template language, and do not claim that PHP, Python or C callbacks execute in the browser.
- Do not change the public render, repeat, merge or save result type merely to expose preview evidence; existing bindings continue to return PDF bytes.
- Do not restore job.json in separate-files Summary or hide the selected stylesheet type behind styles.css.
- Do not relax the canonical report budget: the measured final PDF remains at most 625000 bytes and its visual equivalence must be proved.
- Do not cover PDF pages with measurements, remove mobile access, or weaken English/Spanish text, keyboard access, focus, reduced motion, or brand/light/dark themes.

## slices

- global_gate: e2e

### S1 — Make PDF image optimization preserve visible fidelity
- **Status**: pending
- **Files**: `product/yampdf/core/tests/render_image_policy_spec.rs`, `product/yampdf/core/tests/image_corpus_spec.rs`
- **Gate**: e2e
- **Decisions**: The final PDF optimizer is dimension-preserving and consumes the explicit optimization policy/whole-output gate defined by x-ee977e75 S1-S2. Omitted library policy resolves to the proposal's deterministic lossless default; the preview's balanced policy is explicit and never changes this evidence authority. Every accepted re-encode keeps the exact embedded width and height, color components and source image role; masks, soft masks, alpha/transparency graphs, decode parameters, real ICC profiles and oversized decode graphs remain untouched unless x-ee977e75 proves the graph-safe path. No image is upscaled: a 2400 by 1600 source remains 2400 by 1600, and a 720 by 480 image printed across a full page remains 720 by 480 while evidence records its lower effective density and rejection/retain outcome. QR and one-dimensional barcode cases use decoded-pixel/color comparisons with no module erosion. The whole saved PDF, not one stream, must be strictly smaller and valid before publication; equal/larger or less-safe output returns original bytes. Deduplication remains based on the complete decoded image graph and the shared x-ee977e75 corpus. The 625000-byte report budget is enforced by integrated S7 and never by reducing dimensions or invented pixels.
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves a 2400 by 1600 synthetic RGB source retains exact stored dimensions, has independently decoded PSNR at least 40 dB, and produces a smaller valid whole PDF."
  - "`cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves unsupported, larger, or expired candidates keep original PDF bytes."
  - "`bun tools/scripts/fixtures/image-corpus.script.ts --verify` and `cd product/yampdf/core && cargo test --release --test image_corpus_spec -- --test-threads=1` use the shared x-ee977e75 fixture authority for QR/barcode, ICC, mask/transparency and color fidelity without new corpus files."
  - "`cd product/yampdf/core && cargo test --release -- --test-threads=1` preserves the full native rendering and merge suite."
- ledger: {"activeMs":806240,"agent":"gpt-6.2-sol","at":"2026-12-11T11:01:10.240Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S1/prove-large-image-fidelity-using-shared-policy","wallMs":2626240}

### S2 — Capture per-image fidelity evidence at the real render boundary
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `new:product/yampdf/core/src/render/image_evidence_service.rs`, `product/yampdf/core/src/render/mod.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/tests/render_image_evidence_spec.rs`, `new:tools/scripts/rust/native.helper.spec.ts`, `tools/scripts/rust/native.helper.ts`
- **Gate**: e2e
- **Decisions**: Observe eligible inline opaque PNG RGB data at the pinned browser print boundary. Match an exact canonical pixel digest to a unique supported direct PDF image invocation before reporting embedded dimensions, placement and computed source PPI. Keep unsupported, repeated or ambiguous association unknown. Append a bounded URL-free metadata frame only to explicit worker requests; return the unchanged PDF frame first. Read shared limits through one cached embedded schema, and keep Preview publication in S3.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test render_image_evidence_spec -- --test-threads=1` exercises the pinned browser and real worker. It verifies opted-in metadata follows byte-identical PDF output and that source checksums, exact decoded pixel identity, measured page placement and ordered batch source ordinals match a tested 720×480 PNG at 72 PPI."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test render_image_evidence_spec -- --test-threads=1` proves a repeated source retains its ordinal and leaves page association unknown when there are multiple candidate invocations. Ordinary requests return the existing PDF frame without evidence."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib render::image_evidence_service::tests` verifies exact decoded identities, ambiguous invocations and the bounds loaded from the neutral job schema."
  - "`bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 4 fail tools/scripts/rust/native.helper.spec.ts @85e7284
- ledger: {"activeMs":66089,"agent":"gpt-6.2-sol","at":"2026-12-11T12:26:16.089Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S2/match-bounded-images-to-rendered-pages","wallMs":66089}

### S3 — Make image evidence part of the immutable final session publication
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/tests/image-evidence.spec.ts`
- **Gate**: e2e
- **Decisions**: The server stages PDF bytes, inspect geometry, generation duration, selected style source metadata and image evidence under one token, then atomically commits all of them as one immutable final publication. GET /api/session and its staged counterpart expose the same exact values. A draft, failed compiler, failed render, stale staged token or failed viewer preparation cannot mutate the previous PDF, generation record, evidence, neutral job or Summary source snapshot. Evidence rows are indexed by source id and publication id; checksums identify bytes without exposing source contents.
- acceptance:
  - "`bun test apps/preview/tests/image-evidence.spec.ts --bail` exits 0 and proves staged and committed sessions return identical byte count, duration, image checksums, dimensions, density and fidelity fields for the exact PDF bytes served by /api/pdf."
  - "`bun test apps/preview/tests/image-evidence.spec.ts --bail` exits 0 and proves a compiler error, malformed PDF, stale token and failed commit leave the previous PDF bytes, exact duration, evidence and final Summary snapshot unchanged."
  - "`bun test apps/preview/tests/image-evidence.spec.ts --bail` exits 0 and proves a source with two identical images records each placement separately but deduplicates the repeated checksum/provenance descriptor."
  - "`bunx tsc --noEmit` exits 0."
- criterion-evidence: 1 fail apps/preview/tests/image-evidence.spec.ts @e52dd18
- criterion-evidence: 2 fail apps/preview/tests/image-evidence.spec.ts @e52dd18
- criterion-evidence: 3 fail apps/preview/tests/image-evidence.spec.ts @e52dd18
- ledger: {"activeMs":82310,"agent":"gpt-6.2-sol","at":"2026-12-11T12:28:53.310Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S3/freeze-image-evidence-with-session","wallMs":82310}

### S4 — Expose the exact safe stylesheet failure reason and retain the selected source
- **Status**: pending
- **DependsOn**: [S3]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/code-diagnostics.ui.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `new:apps/preview/src/domain/selected-style.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Compiler and parser failures become a typed safe diagnostic with the selected style language, stable phase, exact bounded cause and optional one-based line/column. The CSS, SCSS, Sass and Less paths preserve the original selected source in the final publication while the compiled CSS remains the neutral runtime input. Every blocked change shows the bilingual UI wrapper plus the safe exact reason; a generic status alone is forbidden. Live-preview and final-render fetch errors read the framed or JSON diagnostic instead of substituting Changes not applied. Source diagnostics never include a data URL, credentials, absolute temporary path or unbounded compiler output.
- acceptance:
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and invalid CSS, SCSS, Sass and Less fixtures assert the exact safe cause, selected language and line/column when available, while source text is not mutated."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and a compiler-timeout or unavailable-compiler reason is shown in the owning control with a bilingual wrapper instead of only Changes not applied / Cambios no aplicados."
  - "`bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves the published snapshot retains original CSS/SCSS/Sass/Less content and the final neutral compiled job as distinct immutable values."
  - "`bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves the previous final PDF bytes, exact generation metadata and Summary snapshot survive format, style validation, render failure and retry."
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @20a2153
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @20a2153
- criterion-evidence: 3 fail apps/preview/tests/document-state.spec.ts @20a2153
- criterion-evidence: 4 fail apps/preview/tests/editor.spec.ts @20a2153
- ledger: {"activeMs":307037,"agent":"gpt-6.2-sol","at":"2026-12-11T12:48:47.037Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S4/keep-exact-final-stylesheet-source","wallMs":307037}

### S5 — Reconstruct separate-file Summary without job.json
- **Status**: pending
- **DependsOn**: [S4, S6]
- **Files**: `apps/preview/package.json`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/summary-workspace.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/sdk-files.ui.ts`, `apps/preview/src/client/styles/components/_summary.scss`, `new:apps/preview/src/features/summary/project-archive.service.ts`, `apps/preview/src/features/summary/summary-feature.service.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/editor.spec.ts`, `new:apps/preview/tests/sdk-language-files.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`, `apps/preview/tests/sdk-truth.spec.ts`, `new:apps/preview/tests/summary-c-files.spec.ts`, `new:apps/preview/tests/summary-files.spec.ts`, `bun.lock`, `new:libs/capabilities/sdk-c-source.service.ts`, `libs/capabilities/sdk-source.registry.ts`, `product/yampdf/bindings/php/README.md`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/python/README.md`, `product/yampdf/bindings/python/src/yampdf/__init__.py`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/network-contract.spec.ts`, `product/yampdf/core/include/yampdf.h`
- **Gate**: e2e
- **Decisions**: Build one ordered reconstruction plan from the committed neutral job and its immutable author source. File mode emits the runtime entrypoint and only nonempty local source files, with indexed paths for genuinely heterogeneous document sources and data.json only for data carried by the neutral publication. Each entrypoint reconstructs the exact job without job.json. Preserve a matching authored CSS, SCSS or Sass source when the association is exact. Preserve original Less or ambiguous author source as an editable companion and hydrate the exact committed compiled CSS without imposing a Less runtime on each SDK. TS, JavaScript, PHP and Python use the existing typed worker transport through a neutral render entrypoint, C uses the checked-in ABI, and web examples use same-origin Preview HTTP. The ZIP download preserves the exact paths and text of the current committed source set.
- acceptance:
  - "`bun test apps/preview/tests/summary-files.spec.ts apps/preview/tests/summary-c-files.spec.ts apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves generated TS/JS, PHP, Python, C and browser modes reconstruct exact neutral jobs, including interleaved batches, nested data, ordered stylesheet slots, Unicode, BOM/CRLF and empty-source omission."
  - "`bun test apps/preview/tests/summary-files.spec.ts --bail` verifies the generated ZIP preserves relative member paths and exact UTF-8 bytes for every generated file, including the original Less companion and the committed compiled stylesheet."
  - "`bun test apps/preview/tests/editor.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` verifies separate files, author styles and portable templates against the existing Preview editor and manifest behavior."
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'final PDF remains nonblank|image optimization controls' --bail` verifies the visible Summary remains tied to the exact final publication; displayed, copied, individually downloaded, and zipped sources come from the same immutable source set."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/summary-files.spec.ts @7b1b5df
- criterion-evidence: 2 fail apps/preview/tests/summary-files.spec.ts @7b1b5df
- criterion-evidence: 3 fail apps/preview/tests/editor.spec.ts @7b1b5df
- criterion-evidence: 4 fail apps/preview/tests/browser.spec.ts @7b1b5df
- ledger: {"activeMs":369518,"agent":"gpt-6.2-sol","at":"2026-12-11T13:13:08.518Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S5/export-exact-source-project-bundles","wallMs":369518}

### S6 — Move measurements into a lateral accessible collapsible panel
- **Status**: pending
- **DependsOn**: [S3, S4, S2]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/document-metrics.ui.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_viewer.scss`, `new:apps/preview/src/domain/image-evidence.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/browser.spec.ts`, `tools/scripts/rust/native.helper.spec.ts`, `tools/scripts/rust/native.helper.ts`
- **Gate**: e2e
- **Decisions**: Build on x-f683995c S2's restored collapse/non-overlap contract rather than re-owning its current-regression proof. The result workspace is a real lateral grid at 1440 by 900 and 1280 by 640 and a stacked second-row grid at 390 by 844; the panel never uses position:absolute and never intersects a PDF canvas or viewer control. A familiar icon button is the accessible command, with bilingual title/aria-label, aria-expanded, aria-controls, visible translated state and focus retention. Collapse releases the entire panel track and recovers the exact prior viewer width/page position within one CSS pixel; repeated cycles may not accumulate drift. Width/content transitions are tokenized and normal motion remains coherent; prefers-reduced-motion changes state immediately while preserving focus and status. S6 owns final evidence content/UX richness, while x-f683995c owns the P0 current-regression closure and semantic publication readiness.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves the evidence region shares grid/stacked space, never uses position:absolute, never intersects a PDF canvas and collapse returns the exact prior viewer width within 1 CSS pixel without moving page ownership elsewhere."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 390 by 844 and proves the expanded measurement region is a reachable independently scrollable second row with no horizontal overflow, clipped evidence or hidden viewer control."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves the familiar icon button has translated English/Spanish title/visible state, aria-expanded, aria-controls, keyboard focus and an operable state in normal motion and prefers-reduced-motion reduce."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 in brand, light and dark themes after repeated expansion/collapse and short-desktop cycles, with every evidence value fitting and no page/canvas/control overlap."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @de5cfe9
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @de5cfe9
- criterion-evidence: 3 fail apps/preview/tests/browser.spec.ts @de5cfe9
- criterion-evidence: 4 fail apps/preview/tests/design.spec.ts @de5cfe9
- ledger: {"activeMs":265261,"agent":"gpt-6.2-sol","at":"2026-12-11T13:20:01.261Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S6/show-measured-images-in-result-rail","wallMs":265261}

### S7 — Prove the integrated fidelity, budget and error-preservation truth
- **Status**: pending
- **DependsOn**: [S1, S2, S3, S4, S5, S6]
- **Files**: `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/preview.spec.ts`, `docs/planning/07-preview.md`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: The canonical report and x-ee977e75 shared corpus are the final acceptance oracle. Optimization policy is explicit: library/omitted jobs use x-ee977e75's deterministic lossless default, while preview jobs select balanced only at the declared preview boundary; S7 never infers or silently flips that policy. A pass requires every accepted output to be strictly smaller than its original whole PDF and at or below the 625000-byte report ceiling, with 2400 by 1600 and full-page 720 by 480 sources retaining exact embedded dimensions, no upscaling, and measured QR/barcode, real-ICC, alpha/mask and color fidelity. Recipe/template publication fixtures at 1440 by 900 and 390 by 844 wait on publication/template IDs from x-f683995c, not generated class names or localized status text. Canonical archive aliases are resolved by versioned registry metadata; no obsolete category string is hardcoded. All 18 archives, the five P0 regressions (alias, recipe publication, 1280 geometry, 390 studio, exact width recovery), staged/committed equality and real CSS/SCSS/Sass/Less failures run as one full preview suite. Documentation records environment, input/output bytes, dimensions, density, checksums, PSNR, color/ICC/mask evidence and the exact failure fixture results.
- acceptance:
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and the 2400 by 1600 canonical report is at most 625000 bytes, strictly smaller than its original whole PDF, records exact source/embedded/printed dimensions, density, checksums and at least 40 dB PSNR, and never publishes equal/larger output."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and a 720 by 480 image at full-page 720 by 480 points remains exactly 720 by 480 embedded pixels, records the resulting effective density without upscaling and passes QR/barcode, real-ICC, mask/transparency and color-difference fidelity from the x-ee977e75 corpus."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves omitted library jobs retain the explicit lossless policy outcome while preview jobs publish balanced only through the declared preview boundary, with no S2 evidence duplication."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and semantic recipe/template publication fixtures succeed at 1440 by 900 and 390 by 844 by publication/template IDs, with exact PDF bytes, duration, measurements and Summary reconstruction."
  - "`bun test apps/preview/tests/sdk-media.spec.ts --bail` exits 0 and all 18 canonical archives publish portably through versioned alias resolution; no test or production wait hardcodes an obsolete category alias."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and independently reproduces then recovers the five latest x-f683995c regressions: archive alias, recipe synchronization, 1280 by 640 geometry, 390 studio progress and exact viewer-width recovery."
  - "`bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and CSS, SCSS, Sass or Less failure preserves byte-identical /api/pdf output, exact generation byte/duration values, prior measurements, image evidence and prior Summary files while the exact safe reason is visible."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."

## dependency graph

```mermaid
graph LR
  S1["S1 PDF image fidelity"] --> S2["S2 render evidence"]
  S2 --> S3["S3 atomic final publication"]
  S3 --> S4["S4 exact diagnostics + source snapshot"]
  S4 --> S5["S5 job-free separate files"]
  S3 --> S6["S6 lateral evidence panel"]
  S5 --> S6
  S1 --> S7["S7 integrated fidelity gate"]
  S2 --> S7
  S3 --> S7
  S4 --> S7
  S5 --> S7
  S6 --> S7
```

## risks

- **Evidence/visual mismatch:** a post-layout image observation can drift from the optimized PDF graph if the render engine changes object ordering. Correlate by source checksum, dimensions, page and placement identity, and fail evidence explicitly instead of substituting estimates.
- **Fidelity versus byte budget:** stronger image retention can exceed 625000 bytes. Preserve dimensions first, then tune lossless deduplication and measured quality; the integrated gate rejects either a budget regression or a PSNR regression.
- **Metadata payload growth:** large documents can carry many image placements. Deduplicate immutable source descriptors by checksum while retaining a compact ordered placement list, and cap diagnostic strings.
- **Responsive panel regression:** a new column can narrow the viewer or push controls offscreen. S6 tests real 1440 by 900 and 390 by 844 geometry in all three themes before approval.
- **Generated-source drift:** runtime setup can diverge from the public bindings while deep reconstruction still looks plausible. S5 executes or parses every language source and compares its reconstructed value to the exact final neutral job.
- **Compiler diagnostics leaking paths or sources:** preserve the useful first error while redacting absolute temporary paths, credentials and data URLs at the shared safe-diagnostic boundary.

## notes

- This is a follow-up to f-211de3b3's measured image budget and inline-diagnostic work and f-6375732e's final publication/Summary work; it does not duplicate their completed slices. It captures the remaining owner-requested deltas visible in the current develop tree.
- `625000` bytes is a decimal 625 KB ceiling, matching the existing 2,500,000-byte baseline multiplied by 0.25.
- S2 evidence and S3 session metadata are internal implementation details. They do not add a new public browser Blob input or change the return type of the existing SDK APIs.

## acceptance

- `cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves a 2400 by 1600 synthetic RGB source retains exact stored dimensions, has independently decoded PSNR at least 40 dB, and produces a smaller valid whole PDF.
- `cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves unsupported, larger, or expired candidates keep original PDF bytes.
- `bun tools/scripts/fixtures/image-corpus.script.ts --verify` and `cd product/yampdf/core && cargo test --release --test image_corpus_spec -- --test-threads=1` use the shared x-ee977e75 fixture authority for QR/barcode, ICC, mask/transparency and color fidelity without new corpus files.
- `cd product/yampdf/core && cargo test --release -- --test-threads=1` preserves the full native rendering and merge suite.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test render_image_evidence_spec -- --test-threads=1` exercises the pinned browser and real worker. It verifies opted-in metadata follows byte-identical PDF output and that source checksums, exact decoded pixel identity, measured page placement and ordered batch source ordinals match a tested 720×480 PNG at 72 PPI.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test render_image_evidence_spec -- --test-threads=1` proves a repeated source retains its ordinal and leaves page association unknown when there are multiple candidate invocations. Ordinary requests return the existing PDF frame without evidence.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --lib render::image_evidence_service::tests` verifies exact decoded identities, ambiguous invocations and the bounds loaded from the neutral job schema.
- `bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass.
- `bun test apps/preview/tests/image-evidence.spec.ts --bail` exits 0 and proves staged and committed sessions return identical byte count, duration, image checksums, dimensions, density and fidelity fields for the exact PDF bytes served by /api/pdf.
- `bun test apps/preview/tests/image-evidence.spec.ts --bail` exits 0 and proves a compiler error, malformed PDF, stale token and failed commit leave the previous PDF bytes, exact duration, evidence and final Summary snapshot unchanged.
- `bun test apps/preview/tests/image-evidence.spec.ts --bail` exits 0 and proves a source with two identical images records each placement separately but deduplicates the repeated checksum/provenance descriptor.
- `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and invalid CSS, SCSS, Sass and Less fixtures assert the exact safe cause, selected language and line/column when available, while source text is not mutated.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and a compiler-timeout or unavailable-compiler reason is shown in the owning control with a bilingual wrapper instead of only Changes not applied / Cambios no aplicados.
- `bun test apps/preview/tests/document-state.spec.ts --bail` exits 0 and proves the published snapshot retains original CSS/SCSS/Sass/Less content and the final neutral compiled job as distinct immutable values.
- `bun test apps/preview/tests/editor.spec.ts --bail` exits 0 and proves the previous final PDF bytes, exact generation metadata and Summary snapshot survive format, style validation, render failure and retry.
- `bun test apps/preview/tests/summary-files.spec.ts apps/preview/tests/summary-c-files.spec.ts apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves generated TS/JS, PHP, Python, C and browser modes reconstruct exact neutral jobs, including interleaved batches, nested data, ordered stylesheet slots, Unicode, BOM/CRLF and empty-source omission.
- `bun test apps/preview/tests/summary-files.spec.ts --bail` verifies the generated ZIP preserves relative member paths and exact UTF-8 bytes for every generated file, including the original Less companion and the committed compiled stylesheet.
- `bun test apps/preview/tests/editor.spec.ts apps/preview/tests/sdk-media.spec.ts --bail` verifies separate files, author styles and portable templates against the existing Preview editor and manifest behavior.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'final PDF remains nonblank|image optimization controls' --bail` verifies the visible Summary remains tied to the exact final publication; displayed, copied, individually downloaded, and zipped sources come from the same immutable source set.
- `bun run typecheck` and `bun run validate` pass.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves the evidence region shares grid/stacked space, never uses position:absolute, never intersects a PDF canvas and collapse returns the exact prior viewer width within 1 CSS pixel without moving page ownership elsewhere.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 390 by 844 and proves the expanded measurement region is a reachable independently scrollable second row with no horizontal overflow, clipped evidence or hidden viewer control.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 and proves the familiar icon button has translated English/Spanish title/visible state, aria-expanded, aria-controls, keyboard focus and an operable state in normal motion and prefers-reduced-motion reduce.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 in brand, light and dark themes after repeated expansion/collapse and short-desktop cycles, with every evidence value fitting and no page/canvas/control overlap.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and the 2400 by 1600 canonical report is at most 625000 bytes, strictly smaller than its original whole PDF, records exact source/embedded/printed dimensions, density, checksums and at least 40 dB PSNR, and never publishes equal/larger output.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and a 720 by 480 image at full-page 720 by 480 points remains exactly 720 by 480 embedded pixels, records the resulting effective density without upscaling and passes QR/barcode, real-ICC, mask/transparency and color-difference fidelity from the x-ee977e75 corpus.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves omitted library jobs retain the explicit lossless policy outcome while preview jobs publish balanced only through the declared preview boundary, with no S2 evidence duplication.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and semantic recipe/template publication fixtures succeed at 1440 by 900 and 390 by 844 by publication/template IDs, with exact PDF bytes, duration, measurements and Summary reconstruction.
- `bun test apps/preview/tests/sdk-media.spec.ts --bail` exits 0 and all 18 canonical archives publish portably through versioned alias resolution; no test or production wait hardcodes an obsolete category alias.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and independently reproduces then recovers the five latest x-f683995c regressions: archive alias, recipe synchronization, 1280 by 640 geometry, 390 studio progress and exact viewer-width recovery.
- `bun test apps/preview/tests/preview.spec.ts --bail` exits 0 and CSS, SCSS, Sass or Less failure preserves byte-identical /api/pdf output, exact generation byte/duration values, prior measurements, image evidence and prior Summary files while the exact safe reason is visible.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T19:14:37.671Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/f-4f76e795-all/preview-fidelity-source-truth"}
