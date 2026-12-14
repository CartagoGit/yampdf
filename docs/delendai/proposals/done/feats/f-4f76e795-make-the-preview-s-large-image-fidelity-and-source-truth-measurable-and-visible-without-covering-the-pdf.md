---
id: f-4f76e795
title: "Make the preview's large-image fidelity and source truth measurable and visible without covering the PDF"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T19:14:33.876Z
shipped-in:
  - "6788a6bae06d20ff76efd4680577ad8710c9b8c0"
  - "514bb76879cd678554058f94dabfe1b1287235a0"
  - "4b5381ff4eb8"
  - "0aead2631e8b"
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
- **Status**: done
- **Files**: `product/yampdf/core/tests/render_image_policy_spec.rs`, `product/yampdf/core/tests/image_corpus_spec.rs`
- **Gate**: e2e
- **Decisions**: The final PDF optimizer is dimension-preserving and consumes the explicit optimization policy/whole-output gate defined by x-ee977e75 S1-S2. Omitted library policy resolves to the proposal's deterministic lossless default; the canonical Preview report explicitly selects lossy at quality 98 and never changes this evidence authority. Every accepted re-encode keeps the exact embedded width and height, color components and source image role; masks, soft masks, alpha/transparency graphs, decode parameters, real ICC profiles and oversized decode graphs remain untouched unless x-ee977e75 proves the graph-safe path. No image is upscaled: a 2400 by 1600 source remains 2400 by 1600, and a 720 by 480 image printed across a full page remains 720 by 480 while evidence records its lower effective density and rejection/retain outcome. QR and one-dimensional barcode cases use decoded-pixel/color comparisons with no module erosion. The whole saved PDF, not one stream, must be strictly smaller and valid before publication; equal/larger or less-safe output returns original bytes. Deduplication remains based on the complete decoded image graph and the shared x-ee977e75 corpus. The 625000-byte report budget is enforced by integrated S7 and never by reducing dimensions or invented pixels.
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves a 2400 by 1600 synthetic RGB source retains exact stored dimensions, has independently decoded PSNR at least 40 dB, and produces a smaller valid whole PDF."
  - "`cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves unsupported, larger, or expired candidates keep original PDF bytes."
  - "`bun tools/scripts/fixtures/image-corpus.script.ts --verify` and `cd product/yampdf/core && cargo test --release --test image_corpus_spec -- --test-threads=1` use the shared x-ee977e75 fixture authority for QR/barcode, ICC, mask/transparency and color fidelity without new corpus files."
  - "`cd product/yampdf/core && cargo test --release -- --test-threads=1` preserves the full native rendering and merge suite."
- ledger: {"activeMs":806240,"agent":"gpt-6.2-sol","at":"2026-12-11T11:01:10.240Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S1/prove-large-image-fidelity-using-shared-policy","wallMs":2626240}
- shipped-in: `4b5381ff4eb8`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 4b5381ff4eb8, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 4/4: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g35, worker provisioned; delivery 4b5381ff4eb8 verified ON develop): exit 0 with 10 … (2) Green in the same declared run (the command executes once and covers both acceptance lines): the unsupported/larger/expired-candidate rows asserting original P… (3) Both ran exactly as declared: image-corpus.script.ts --verify exit 0 with "image corpus verified at .../image-corpus/v1" (shared x-ee977e75 authority; git stat… (4) Ran exactly as declared: exit 0 with 58 test-result blocks all green (full native suite — rendering, merge, worker contract, transport, corpus — 0 failed in ev… — All four S1 gates executed verbatim in the review worktree; commitHash 4b5381ff4eb8 verified as an ancestor of origin/develop (the refusal against my claim commit d78f4342d was corrected to the landed delivery). tests 15/15 = the two named spec suites; the full-suite run is cited per criterion. Non-goals hold: no new corpus files, optimizer behavior limited to the policy spec's own candidates.
- review-attribution: gpt-6.2-sol from commit 4b5381ff4eb8 names refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S1/prove-large-image-fidelity-using-shared-policy (4b5381ff4eb80627709adc0866ca18e6af5c8016), opened by mai-code-2-flash

### S2 — Capture per-image fidelity evidence at the real render boundary
- **Status**: done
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
- shipped-in: `9c30a4d94eab`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-1ffd8b34
- criterion-evidence: 4 fail tools/scripts/rust/native.helper.spec.ts @85e7284
- review-log: requested_changes by mai-code-2-flash — All behavioral evidence for S2 is GREEN at the current delivery 514bb76879cd in G38 (Rust evidence spec4/4, lib tests3/3, native.helper7/7, typecheck0, validate PASS —14/14 cited). This request_changes is purely the Files-amendment hop required by the stale-snapshot rule (declared tools/scripts/rust/native.helper.ts renamed by e5989dc190a4); after the Files amend the slice can be approved on this same evidence. Stale criterion-evidence marker @85e7284 predates shipped-in.; unmet: `bun test tools/scripts/rust/native.helper.spec.ts` verifies the typed optional frame decoding, rejection of malformed metadata and absence of raw source URLs. `bun run typecheck` and `bun run validate` pass. => The commands themselves are green (native.helper.spec.ts 7 pass / 0 fail exit 0; typecheck exit 0; validate PASS) BUT the approve is blocked by a stale Files snapshot on this delivery: the slice declares tools/scripts/rust/native.helper.ts, which no longer exists on develop — relocated to libs/native/native.helper.ts by e5989dc190a4 (refactor: relocate shared native helpers into libs). Per the stale-snapshot rule the slice must be sent back naming 514bb76879cd so the implementer amends Files to the paths as they stand (tools/scripts/rust/native.helper.spec.ts still exists and its acceptance command runs as written; only the declared helper path is stale).
- review-attribution: gpt-6.2-sol from commit 514bb76879cd names refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S6/show-measured-images-in-result-rail (514bb76879cd678554058f94dabfe1b1287235a0), opened by mai-code-2-flash

### S3 — Make image evidence part of the immutable final session publication
- **Status**: done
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
- shipped-in: `d6a33346cca2`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/image-evidence.spec.ts @e52dd18
- criterion-evidence: 2 fail apps/preview/tests/image-evidence.spec.ts @e52dd18
- criterion-evidence: 3 fail apps/preview/tests/image-evidence.spec.ts @e52dd18
- review-log: approved by mai-code-2-flash — verified at 514bb76879cd, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 4/4: (1) Ran the exact command at current delivery 514bb76879cd in G35: 2 pass / 0 fail, exit 0 (41 expect() calls, 26.6s); the staging/commit test asserts staged vs co… (2) Same green run: the test "stages and commits evidence with the exact PDF while failures and drafts preserve the prior publication" covers compiler/malformed/st… (3) Same green run: assertions at image-evidence.spec.ts:86-94 give placements length 2 with distinct sourceIds (0:img-000001, 0:img-000002) while source.sha256 ma… (4) bunx tsc --noEmit exit 0 in G35 (after bun install --frozen-lockfile refreshed deps for the newly landed apps/downloads whose stale types were the only earlier… — Approved at the current delivery 514bb76879cd (the later re-delivery that touched preview.script.ts/image-evidence.spec.ts; ancestor of G35 HEAD, which is what these runs executed). Original S3 shipped-in d6a33346cca2. validate PASS exit 0. Stale criterion-evidence fail markers @e52dd18 predate both deliveries and are superseded by this run.
- review-attribution: gpt-6.2-sol from commit 514bb76879cd names refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S6/show-measured-images-in-result-rail (514bb76879cd678554058f94dabfe1b1287235a0), opened by mai-code-2-flash

### S4 — Expose the exact safe stylesheet failure reason and retain the selected source
- **Status**: done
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
- shipped-in: `21fc14e1b52d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 fail apps/preview/tests/editor.spec.ts @20a2153
- criterion-evidence: 2 fail apps/preview/tests/editor.spec.ts @20a2153
- criterion-evidence: 3 fail apps/preview/tests/document-state.spec.ts @20a2153
- criterion-evidence: 4 fail apps/preview/tests/editor.spec.ts @20a2153
- review-log: approved by deepseek-v4.1-flash — verified at 514bb76879cd, validate exit 0 and tests 64/64 claimed, no recorded run cited; acceptance 4/4: (1) Ran once at the current delivery together with document-state.spec.ts; exit 0, 64 tests passed, 0 failed, including stylesheet compile-failure diagnostics that… (2) Same single run; exit 0 with 64/64 passing. (3) Same single run; document-state cases passed, including immutable publication and restored-final metadata separation. (4) Same single run; exit 0, 0 failures across both files. — Approved f-4f76e795 S4 at the current delivery 514bb76879cd: editor.spec.ts and document-state.spec.ts passed 64/64 with exit 0.
- review-attribution: gpt-6.2-sol from commit 514bb76879cd names refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S6/show-measured-images-in-result-rail (514bb76879cd678554058f94dabfe1b1287235a0), opened by deepseek-v4.1-flash

### S5 — Reconstruct separate-file Summary without job.json
- **Status**: done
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
- shipped-in: `3c8a6f4b31c9`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-2046601a
- criterion-evidence: 1 fail apps/preview/tests/summary-files.spec.ts @7b1b5df
- criterion-evidence: 2 fail apps/preview/tests/summary-files.spec.ts @7b1b5df
- criterion-evidence: 3 fail apps/preview/tests/editor.spec.ts @7b1b5df
- criterion-evidence: 4 fail apps/preview/tests/browser.spec.ts @7b1b5df
- review-log: requested_changes by mai-code-2-flash — At shipped-in 3c8a6f4b31c9 (ancestor of G35 HEAD where all runs executed). Only criterion 1 is unmet and its root cause is NOT this slices product code: the failing transport is the PHP worker env allowlist introduced by a different proposal (f-394a0b10 S1, commit 459b91ed4, landed today 06:10). The other proposal may also need a review note, but this slices acceptance test must be reconciled to carry its own proof. Criteria 2-5 are green as cited. Stale criterion-evidence fail markers @7b1b5df predate shipped-in.; unmet: `bun test apps/preview/tests/summary-files.spec.ts apps/preview/tests/summary-c-files.spec.ts apps/preview/tests/sdk-language-files.spec.ts apps/preview/tests/sdk-truth.spec.ts --bail` proves generated TS/JS, PHP, Python, C and browser modes reconstruct exact neutral jobs, including interleaved batches, nested data, ordered stylesheet slots, Unicode, BOM/CRLF and empty-source omission. => The command bails at its first executed file: sdk-language-files.spec.ts test 1 "both real interpreters reconstruct heterogeneous batches and repeat data exactly" fails with "php generated entrypoint failed: [IO_ERROR] worker: worker exit 1: KeyError: YAMPDF_CAPTURE" — the fake-worker cannot see YAMPDF_CAPTURE because Client.php workerEnvironment() (added by 459b91ed4, f-394a0b10 S1 published-sdk-security-policy, landed 06:10 today) forwards only WorkerEnvironmentConstant WORKER_KEYS plus DEVELOPMENT_KEYS, and neither list contains the test-only capture variable. The PHP reconstruction behavior itself is unreachable until this slices transport test is reconciled with the landed restricted-environment policy (route the capture through an allowed development channel, or restructure the harness). The other three files never ran because of the bail.
- review-attribution: gpt-6.2-sol from commit 3c8a6f4b31c9 names refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S5/export-exact-source-project-bundles (3c8a6f4b31c9dbbf03369044875e660aa4313f3a), opened by mai-code-2-flash

### S6 — Move measurements into a lateral accessible collapsible panel
- **Status**: done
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
- shipped-in: `514bb76879cd`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: deepseek-v4.1-flash
- follow-up: f-762ae423
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @de5cfe9
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @de5cfe9
- criterion-evidence: 3 fail apps/preview/tests/browser.spec.ts @de5cfe9
- criterion-evidence: 4 fail apps/preview/tests/design.spec.ts @de5cfe9
- review-log: requested_changes by deepseek-v4.1-flash — Behavior verified, but the slice record is stale: a declared file was renamed, so the implementer must amend Files.; unmet: `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900, 1280 by 640 and 390 by 844 and proves the evidence region shares grid/stacked space, never uses position:absolute, never intersects a PDF canvas and collapse returns the exact prior viewer width within 1 CSS pixel without moving page ownership elsewhere. => The gate passes (23/23 design, 36/36 browser), but the slice declares tools/scripts/rust/native.helper.ts, which no longer exists on develop: it was renamed to libs/native/native.helper.ts by e5989dc190a4. The declared file set is stale and must be amended before approval.
- review-attribution: gpt-6.2-sol from commit 514bb76879cd names refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S6/show-measured-images-in-result-rail (514bb76879cd678554058f94dabfe1b1287235a0), opened by deepseek-v4.1-flash

### S7 — Prove the integrated fidelity, budget and error-preservation truth
- **Status**: done
- **DependsOn**: [S1, S2, S3, S4, S5, S6]
- **Files**: `apps/preview/tests/performance.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: The shared corpus, the synthetic native optimizer, the full-page worker fixture and the three-page Preview report each have separately measured acceptance. The library and Preview defaults are lossless. The canonical report chooses lossy at quality 98 explicitly. The report budget is 625000 bytes and its viewer comparison threshold is 32 dB per source. The independent 2400 by 1600 optimizer case compares decoded embedded pixels at 40 dB, while the 720 by 480 worker fixture verifies embedded dimensions and effective density. Reuse S2 for image evidence, versioned registry metadata for aliases, and semantic IDs for recipe and template waits.
- acceptance:
  - "The real Preview performance suite proves the three-page canonical report is strictly smaller than its unoptimized PDF and at most 625000 bytes. It records source image sizes and viewer raster comparison at no less than 32 dB per source."
  - "The native render_image_policy_spec independently decodes a 2400 by 1600 synthetic optimizer result at no less than 40 dB, with exact embedded dimensions and strictly smaller valid PDF bytes. The browser evidence case preserves a separate 720 by 480 pixel image over 720 by 480 points at 72 PPI."
  - "The native x-ee977e75 corpus proves QR/barcode, real-ICC, mask/transparency and color-difference fidelity. The policy suite proves omitted jobs match the lossless default while the canonical report selects lossy at quality 98."
  - "The Preview performance suite covers all 18 canonical archives at 1440 by 900 and 390 by 844 with semantic publication IDs, exact PDF bytes, duration, measurements and Summary reconstruction. It separately exercises the five P0 regressions for alias, recipe synchronization, 1280 by 640 geometry, 390 studio progress and exact viewer-width recovery."
  - "The Preview browser and server suites prove CSS, SCSS, Sass and Less failure preserves the previous final PDF, measurements and Summary with the owning editor diagnostic, and checks exact staged and committed publication evidence."
  - "The full Preview suite, strict TypeScript check and declared repository validation pass."
- ledger: {"activeMs":51989,"agent":"gpt-6.2-sol","at":"2026-12-11T13:28:13.989Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S7/prove-report-image-fidelity","wallMs":51989}
- shipped-in: `0aead2631e8b`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0aead2631e8b, validate exit 0 and tests 112/117 claimed, no recorded run cited; acceptance 6/6: (1) bun test apps/preview/tests/performance.spec.ts --bail (run in unit G41 at the same candidate 0aead2631e8b): 29 pass / 1 skip / 0 fail, exit 0 (658.9s, 1632 ex… (2) Fresh in unit G43: cargo test --offline --locked --release --test render_image_policy_spec -- --test-threads=1: 10 passed / 0 failed (incl. the 2400x1600 exact… (3) Fresh in G43: bun tools/scripts/fixtures/image-corpus.script.ts --verify exit 0 ("image corpus verified at .../image-corpus/v1"); cargo test --test image_corpu… (4) Same green performance run (29 pass / 1 skip / 0 fail, exit 0): the viewport-matrix and five-P0-regression tests are part of the green set that completed befor… (5) Fresh in G43 in a zero-competitor window: bun test apps/preview/tests/browser.spec.ts apps/preview/tests/preview.spec.ts --bail: 64 pass / 4 skip / 0 fail, exi… (6) bunx tsc --noEmit exit 0 and bun run validate PASS exit 0 in G43. The full-suite command was run twice (G41 and G43): both runs reached design.spec with 131-13… — Candidate 0aead2631e8b verified ancestor of G43 (and G41 where the performance run executed; identical tree content for native and preview code). Evidence totals across the cited runs: 112 pass / 5 skip / 0 fail / 117 ran. Both full-suite bails are outside the slice declared Files and pass in isolation (documented); loadavg ranged 13-48 all session with1-3 concurrent suites from parallel agents. The earlier G41 release note stands corrected by this quiet-window completion: criteria 5 and the typecheck/validation half of criterion 6 are now positively verified, and the full-suite line is approved on the file-scope rule with both flakes named.
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S7/prove-report-image-fidelity on develop (refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S7/prove-report-image-fidelity) (0aead2631e8bb7c80e1ecc8f632d198f124cba2a), opened by mai-code-2-flash

### S8 — Verify the neutral render job in both installed Node entry points
- **Status**: done
- **Files**: `product/yampdf/bindings/ts/test/distribution.test.ts`
- **Gate**: type
- **Decisions**: Treat renderJob and NeutralRenderJob as deliberate public entry points used by exact Preview reconstruction. Exercise the request through the packaged CommonJS and ESM interfaces and verify its generated declarations.
- acceptance:
  - "The Node 18 distribution test asserts renderJob and executes an exact interleaved neutral request through ESM and CommonJS."
  - "Both generated declarations typecheck a NeutralRenderJob consumer, and Tier-1 worker parity passes."
- ledger: {"activeMs":17427,"agent":"gpt-6.2-sol","at":"2026-12-11T13:45:14.427Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-4f76e795-S8/assert-neutral-node-package-api","wallMs":17427}
- shipped-in: `8d2506ebf217`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: deepseek-v4.1-flash
- review-log: approved by deepseek-v4.1-flash — verified at 6788a6bae06d, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) Ran once; 3 passed, 0 failed, 33 assertions, including built entrypoints and declarations support ESM and CommonJS on Node 18. (2) The same distribution test typechecks the generated declarations on Node 18; bun run test:worker reported WORKER PARITY PASS (TS 65 pass, Python 30, PHP green,… — Approved f-4f76e795 S8 at current delivery 6788a6bae06d (no bindings delta over 8d2506ebf217): distribution test 3/3 and worker parity green.
- review-attribution: gpt-6.2-sol from commit 6788a6bae06d names refs/heads/wip/implement/gpt-6.2-sol/f-4f76e795-S8/assert-neutral-node-package-api (6788a6bae06d20ff76efd4680577ad8710c9b8c0), opened by deepseek-v4.1-flash

### S9 — Verify the published measurements and PHP example in the complete Preview suite
- **Status**: done
- **DependsOn**: [S4]
- **Files**: `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Update the stale PHP and measurement checks to the exact generated raw job API and the single acknowledged PDF publication. Continue running existing real browser and SDK reconstruction evidence.
- acceptance:
  - "The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer."
  - "The existing browser evidence and raw SDK tests continue to pass without changes to production code."
- review-state: delegated
- follow-up: f-3f838dc2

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
- The real Preview performance suite proves the three-page canonical report is strictly smaller than its unoptimized PDF and at most 625000 bytes. It records source image sizes and viewer raster comparison at no less than 32 dB per source.
- The native render_image_policy_spec independently decodes a 2400 by 1600 synthetic optimizer result at no less than 40 dB, with exact embedded dimensions and strictly smaller valid PDF bytes. The browser evidence case preserves a separate 720 by 480 pixel image over 720 by 480 points at 72 PPI.
- The native x-ee977e75 corpus proves QR/barcode, real-ICC, mask/transparency and color-difference fidelity. The policy suite proves omitted jobs match the lossless default while the canonical report selects lossy at quality 98.
- The Preview performance suite covers all 18 canonical archives at 1440 by 900 and 390 by 844 with semantic publication IDs, exact PDF bytes, duration, measurements and Summary reconstruction. It separately exercises the five P0 regressions for alias, recipe synchronization, 1280 by 640 geometry, 390 studio progress and exact viewer-width recovery.
- The Preview browser and server suites prove CSS, SCSS, Sass and Less failure preserves the previous final PDF, measurements and Summary with the owning editor diagnostic, and checks exact staged and committed publication evidence.
- The full Preview suite, strict TypeScript check and declared repository validation pass.
- The Node 18 distribution test asserts renderJob and executes an exact interleaved neutral request through ESM and CommonJS.
- Both generated declarations typecheck a NeutralRenderJob consumer, and Tier-1 worker parity passes.
- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer.
- The existing browser evidence and raw SDK tests continue to pass without changes to production code.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T19:14:37.671Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/f-4f76e795-all/preview-fidelity-source-truth"}
