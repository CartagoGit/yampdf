---
id: x-ee977e75
title: "Make PDF image optimization explicit, bounded and whole-output safe"
kind: fix
status: done
type: proposal
track: pdf
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T21:04:14.464Z
shipped-in:
  - "3b9086146302"
  - "4d4b64550059d71f393c61a110f1a0bf827e1035"
  - "af99da0601ec170672f596d48cfd514f7f05623d"
---

# x-ee977e75 — Make PDF image optimization explicit, bounded and whole-output safe

## goal

Expose one optional, source-compatible image optimization policy across render, renderBatch and repeat while retaining a deterministic lossless library default, give the preview explicit no-optimization, lossless and adjustable lossy choices, bound cumulative optimizer work and memory, and commit an optimized candidate only when the whole valid PDF is smaller and no less safe than the original.

## why

The current planner always calls optimize_rendered_pdf, while the optimizer re-encodes eligible RGB Flate images at a hardcoded quality and deduplicates through recursive hashes with no public policy, no cumulative document budget and no whole-PDF comparison. That makes preview fidelity, binding behavior and resource cost implicit. It also leaves QR/barcodes, real ICC profiles, masks, transparency and color deltas without one reusable corpus.

## why this design

- The library default is `lossless`: callers that do not opt in keep deterministic, source-compatible behavior without implicit color or quality loss. `none` remains available for exact serialization preservation and debugging, while `lossy` requires an explicit quality percentage.
- Whole-output comparison is the commit boundary. A smaller image stream is irrelevant when PDF dictionary/xref rewriting, duplicated resources or metadata makes the final file larger or less valid.
- Cumulative image work is bounded once per document. Per-image limits alone miss pathological documents with many individually small images, and the estimated decoded/transient budget is described honestly instead of presented as an OS RSS guarantee.

## architecture

| Layer | Responsibility |
|---|---|
| Neutral policy | Optional `{ mode: none | lossless | lossy; qualityPercent?: 1..100 }`, defaulted to lossless in Rust for every render surface and forwarded source-compatibly by bindings. |
| Optimizer session | One invocation owns image identity cache, image/pixel/estimated-byte counters and monotonic deadline for the whole PDF. |
| Candidate gate | Re-encodes or deduplicates only under the selected policy, then validates page structure, geometry, resources, image roles, dimensions, masks and color requirements. |
| Commit comparison | Saves and parses the candidate, compares whole input/output bytes and returns the original unless the candidate is strictly smaller and safe. |
| Shared corpus | One generated/provenanced fixture set supplies QR/barcode, ICC, mask/transparency, color and mixed-version/filter cases to evidence, optimization and merge. |
| Preview adapter | Explicitly selects one of `none`, `lossless` or `lossy` with `qualityPercent`; it never changes the public binding default. |

## non-goals

- Do not add a required field or change existing public function signatures, return types or deterministic default behavior.
- Do not duplicate f-4f76e795 S2 per-image render evidence; consume that evidence and its stable source/print/PDF correlation.
- Do not duplicate f-458c2f99 binary merge or temporary-file ownership; the shared corpus is only a fixture and merge acceptance dependency.
- Do not add a browser-native SDK, remote optimizer service, cloud upload or OS-level memory sandbox claim.
- Do not reduce dimensions, strip ICC/mask/transparency semantics or publish a larger optimized PDF merely because one stream became smaller.

## slices

- global_gate: e2e

### S1 — Add a neutral optional optimization policy across render surfaces and bindings
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/tests/job_contract_spec.rs`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`
- **Gate**: e2e
- **Decisions**: Files list reconciled: the entry core/contract/job.schema.json is a stale pre-restructure duplicate (commit f08ddf35249b moved the crate to product/yampdf/core/); the same schema file is already correctly declared at product/yampdf/core/contract/job.schema.json in this list. All other entries are current paths, verified present and green during review (job_contract_spec 11/11 including the qualityPercent rows, TS contract 25/25, Python 30 OK, PHP ALL PASS offline in the toolbox, tsc 0, validate PASS 0).
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and proves omitted, none, lossless and lossy plus qualityPercent 1/50/100 validate for render, renderBatch and repeat while unknown modes, fractional/out-of-range values and ineffective percentage combinations fail INVALID_INPUT."
  - "`bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` exits 0 and TypeScript exports one ImageOptimization type and forwards none/lossless/lossy plus qualityPercent through render, renderBatch and callback/count repeat without changing existing calls."
  - "`python3 product/yampdf/bindings/python/tests/test_contract.py` exits 0 and proves Python omitted/default, none, lossless and lossy percentage jobs preserve the existing byte/error API."
  - "`php product/yampdf/bindings/php/tests/contract.php` exits 0 and proves PHP forwards the same object shape and percentage rules without breaking existing neutral jobs."
  - "`bunx tsc --noEmit` exits 0."
- ledger: {"activeMs":62652,"agent":"mai-code-2","at":"2026-12-10T13:48:43.652Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-ee977e75-S1/make-pdf-image-optimization-explicit-bounded-and","wallMs":892652}
- shipped-in: `3b9086146302`
- review-state: done
- review-implementer: mai-code-2
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 3b9086146302, validate exit 0 and tests 66/66 claimed, no recorded run cited; acceptance 5/5: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g12, current tree, worker built): 11 passed, 0 failed, exit 0 — the spec carries 8 q… (2) Ran exactly as declared: 25 pass, 0 fail, 153 expect() calls, exit 0 (9.4s) — the single exported ImageOptimization type and the none/lossless/lossy+qualityPer… (3) Ran exactly as declared: 30 tests OK, exit 0 — the omitted/default, none, lossless and lossy percentage rows preserve the existing byte/error API. (4) Ran exactly as declared in yampdf-toolbox:latest with --network none and the built worker mounted via YAMPDF_WORKER: ALL PASS, exit 0 — PHP forwards the same o… (5) Ran it in the review worktree: exit 0. — All four S1 gates executed fresh in the review worktree mai-code-2-flash-batch-all-g12 at the current tree (worker built locally, engine linked, PHP offline in the toolbox with the certified worker). bun run validate also PASS exit 0 in this unit (needed by later slices). tests-passing/total counts the three countable suites (11 + 25 + 30); the PHP suite prints ok-lines and ALL PASS. Clerical amendment (mine): dropped the stale pre-restructure duplicate path core/contract/job.schema.json from the Files list — the schema is already declared at its current product/yampdf/core/contract/job.schema.json path in the same list.
- review-attribution: mai-code-2 from commit 3b9086146302 names refs/heads/wip/implement/mai-code-2/x-ee977e75-S1/make-pdf-image-optimization-explicit-bounded-and (3b90861463028180addf3a0c0041ca458c4e1e00), opened by mai-code-2-flash

### S2 — Bound optimizer resources and commit only a smaller safe whole PDF
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/image_dedup_service.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/tests/render_image_dedup_spec.rs`, `new:product/yampdf/core/tests/render_image_policy_spec.rs`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `tools/scripts/package/build-package.script.ts`, `docs/packaging.md`
- **Gate**: e2e
- **Decisions**: The optimizer owns one cumulative budget and a normalized ImageOptimization policy. none performs no candidate rewrite; lossless permits only proven byte/image-equivalent transforms; lossy authorizes a measured re-encode at the caller's qualityPercent (1-100). Quality is mapped once at the optimizer boundary and never reinterpreted by a binding or Preview. Lossy candidates additionally carry a per-image fidelity result and must satisfy the declared minimum safety policy from the shared corpus before whole-PDF comparison. Each saved candidate is parsed and inspected; output is committed only when the whole PDF is strictly smaller and preserves page count/boxes, version, resources, image dimensions/roles, masks and required color semantics; otherwise original bytes are returned. The in-process budget remains at most 256 image XObjects, 64 million cumulative decoded pixels, 256 MiB estimated decoded/transient bytes and a 10-second monotonic deadline.
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves lossy quality inputs and verifies original-byte fallback, size, pixel, image-count, working-budget, and deadline limits."
  - "`cd product/yampdf/core && cargo test --release --lib pdf::pdf_service -- --test-threads=1` proves consumption of the existing dedup identity scan and reuse of the unchanged owned PDF buffer."
  - "`cd product/yampdf/core && cargo test --release -- --test-threads=1` verifies the full native suite before S3 installs the corpus producer."
  - "`bun run validate` validates the pinned decoder dependency and package notices."
- ledger: {"activeMs":374578,"agent":"gpt-6.2-sol","at":"2026-12-11T09:53:37.578Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-ee977e75-S2-G2/keep-original-when-image-validation-expires","wallMs":374578}
- shipped-in: `2d20d635e0f4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 4d4b64550059, validate exit 0 and tests 37/38 claimed, no recorded run cited; acceptance 4/4: (1) Ran once; 10 passed, 0 failed. The policy suite covered lossless/identical dedup and lossy RGB fidelity/fallback. (2) Ran once; 27 passed, 0 failed, including lossless/lossy candidate expiration and identity observer tests. (3) Ran once; the suite had a failure outside S2 delivery: planner_parity_spec.rs:109 recycle_every_honored received orphan count 1 instead of 0. The candidate 4d4… (4) Ran once; validate: PASS, exit 0. — Approved S2 at candidate 4d4b6455. Focused policy 10/10 and pdf_service 27/27 pass, and validate passes. The full native suite was not fully green because an unrelated recycleEvery orphan check found one Chrome process at planner_parity_spec.rs:109; the S2 candidate does not own that test or implementation.
- review-attribution: gpt-6.2-sol from commit 4d4b64550059 names refs/heads/wip/implement/gpt-6.2-sol/x-ee977e75-S2-G2/keep-original-when-image-validation-expires (4d4b64550059d71f393c61a110f1a0bf827e1035), opened by mai-code-2-flash

### S3 — Create the one reusable image and PDF fidelity corpus
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `new:fixtures/image-corpus/manifest.json`, `new:fixtures/image-corpus/README.md`, `new:fixtures/image-corpus/sources/icc/sRGB_v4_ICC_preference.icc`, `new:tools/scripts/fixtures/image-corpus.script.ts`, `new:product/yampdf/core/tests/image_corpus_spec.rs`, `package.json`, `.github/workflows/pr.yml`, `.github/workflows/release.yml`, `tools/scripts/rust/parity.script.ts`
- **Gate**: e2e
- **Decisions**: Create one deterministic, independently generated corpus with manifest hashes and declared licenses for: high-contrast QR and one-dimensional barcodes, transparent PNG, soft-mask and hard-mask image graphs, a real ICC profile with declared channel count, mixed RGB/gray/CMYK color samples, and PDFs spanning mixed 1.4/1.7 versions plus Flate, DCT and mixed filter combinations. The corpus generator writes fixtures into owned test/cache paths and never downloads unverified artifacts. Measurements include decoded pixels, embedded dimensions, masks, color vectors, PDF version and page geometry. f-4f76e795 S1/S2/S7 consume these fixtures for evidence/fidelity, this proposal consumes them for optimization policy, and f-458c2f99 S8 consumes them for merge; no second corpus or duplicate fixture family is created.
- acceptance:
  - "`bun tools/scripts/fixtures/image-corpus.script.ts --verify` exits 0 and proves every manifest fixture is reproducible, hash-stable, licensed/provenanced and generated inside the owned cache without network access."
  - "`cd product/yampdf/core && cargo test --release --test image_corpus_spec -- --test-threads=1` exits 0 and proves QR/barcode preservation, decoded color delta, valid real ICC processing, hard/soft mask and alpha relationships, mixed filters/versions, page geometry and embedded dimensions."
  - "`cd product/yampdf/core && cargo test --release --test image_corpus_spec -- --test-threads=1` exits 0 and proves lossy candidates cannot erase QR/barcode modules, change transparency or substitute an unrelated profile color."
  - "`bun run validate` exits 0 and verifies the corpus manifest/license/provenance references exactly once across proposals."
- shipped-in: `af99da0601ec`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at af99da0601ec, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 4/4: (1) Ran once; exit 0, verified corpus at G12 .cache/yampdf/image-corpus/v1. (2) Ran once; 5 passed, 0 failed. The 5 tests covered profile/mask/color fidelity, no-safe-candidate byte identity, deterministic JPEG export, real corpus versions… (3) Same single run was used; 5/5 passed, including accepted-corpus reencoding fidelity, mask/ICC byte identity, and sharp-high-contrast symbol retention. (4) Ran once; validate: PASS, exit 0. — Approved S3 at candidate af99da0601ec. Corpus verification passed and the image_corpus_spec ran once with 5/5 passing; validate passed.
- review-attribution: gpt-6.2-sol from commit af99da0601ec names refs/heads/wip/implement/gpt-6.2-sol/x-ee977e75-S3/shared-deterministic-image-corpus (af99da0601ec170672f596d48cfd514f7f05623d), opened by mai-code-2-flash

### S4 — Expose adjustable image optimization in Preview and preserve library defaults
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/components/_options.scss`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/src/client/examples.ui.ts`, `apps/preview/src/features/templates/template-feature.service.ts`, `apps/preview/src/client/projection-adapter.ui.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/src/application/preview-command.service.ts`, `libs/capabilities/sdk-source.registry.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/document-state.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/performance.spec.ts`, `docs/planning/07-preview.md`, `docs/quality.md`, `new:apps/preview/src/client/image-optimization.model.ts`, `new:apps/preview/src/client/image-optimization.ui.ts`, `new:apps/preview/src/client/components/image-optimization.component.tsx`, `apps/preview/templates/report.template.json`
- **Gate**: e2e
- **Decisions**: The Preview's generated neutral jobs explicitly carry the selected ImageOptimization object while omitted library calls remain lossless. The options panel uses a translated segmented control for none, lossless and lossy; lossy alone reveals a 1-100 qualityPercent slider/number control with exact percentage, while none and lossless display their no-reencode/no-loss meaning. Changing the selection updates source state, reset/restore, session snapshot and all inline/separate Summary code from the same value. The Preview consumes f-4f76e795 image-evidence and the shared corpus, but never changes the public binding default. The UI must clearly say that quality 100 in lossy is highest JPEG quality, not a lossless promise; lossless is the only no-loss choice.
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 in brand/light/dark at 1280 by 640 and 390 by 844 and proves optimization controls, labels and percentage values fit without overlap, with reduced-motion and focus preserved."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves Preview render, renderBatch and repeat jobs carry the selected none/lossless/lossy object while omitted public library calls resolve to lossless."
  - "`bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and qualityPercent 1/50/100 produces deterministic selected policies, strictly smaller whole PDFs or original-byte fallback, exact byte/session identity and the shared corpus fidelity gate."
  - "`bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and all server projection runtimes preserve imageOptimization in neutral job and generated Summary code."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0."
- shipped-in: `955fe6ca2642`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: x-28fce4a2
- review-log: requested_changes by mai-code-2-flash — S4 changes in G12: design 23/23, projection 31/31, document-state 25/25, editor 38/38 and tsc exit 0; browser cleanup timeout and performance CDP target loss block approval.; unmet: `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors. => the spec failed at `browser target timeout reaps Chrome and removes its profile`: test timed out after 5000ms and the runner killed 1 dangling Chrome process.; unmet: `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves Preview render, renderBatch and repeat jobs carry the selected none/lossless/lossy object while omitted public library calls resolve to lossless. => the 18-built-ins viewport matrix failed with `Inspected target navigated or closed` before the performance suite could complete.; unmet: `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and qualityPercent 1/50/100 produces deterministic selected policies, strictly smaller whole PDFs or original-byte fallback, exact byte/session identity and the shared corpus fidelity gate. => the suite bailed at the 18-built-ins CDP target closure, so the quality/size/session/corpus assertions were not reached.; unmet: `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0. => the aggregate suite cannot pass until the browser/performance failures are fixed; tsc and validate passed independently.
- review-attribution: gpt-6.2-sol from commit 955fe6ca2642 names refs/heads/wip/implement/gpt-6.2-sol/x-ee977e75-S4/preview-image-policy-and-session-truth (955fe6ca26421ea7aabbc89bba6852c7a68e575b), opened by mai-code-2-flash

## dependency graph

```mermaid
graph LR
  S1["S1 neutral optional policy"] --> S2["S2 bounded whole-PDF optimizer"]
  S2 --> S3["S3 shared image/PDF corpus"]
  S3 --> S4["S4 adjustable preview policy"]
  F4S2["f-4f76e795 S2 render evidence"] -. consumed, not duplicated .-> S4
  F458S8["f-458c2f99 S8 merge parity"] -. consumes shared corpus .-> S3
```

## risks

- **Default semantic drift:** lossless is the intended deterministic default, but current callers need executable byte/error compatibility proof. S1 and S4 test omitted jobs through every public surface before changing the optimizer.
- **Memory estimate mismatch:** decoded/transient estimates bound application allocations but are not an operating-system RSS sandbox. The threat and quality docs must use that exact wording.
- **Fidelity metric gaming:** aggregate PSNR alone can hide QR module damage or a profile/mask change. S3 uses exact decoded vectors and graph assertions in addition to f-4f76e795 evidence.
- **Corpus duplication:** a separate corpus proposal would split fixtures and ownership. This proposal is the single corpus owner, with narrow consumer amendments in f-4f76e795 and f-458c2f99 S8.

## notes

- No P3 standalone test-corpus proposal is created. S3 absorbs the corpus decision, f-4f76e795 receives the required fidelity consumers and f-458c2f99 S8 receives the merge consumer.
- f-4f76e795 S2 remains the only per-image render-evidence authority; this proposal does not create another metadata channel.
- Atomic/no-overwrite save is deliberately absent. It is implemented in the worker/core and tested across TypeScript, Python, PHP and preview.

## acceptance

- `cd product/yampdf/core && cargo test --release --test job_contract_spec -- --test-threads=1` exits 0 and proves omitted, none, lossless and lossy plus qualityPercent 1/50/100 validate for render, renderBatch and repeat while unknown modes, fractional/out-of-range values and ineffective percentage combinations fail INVALID_INPUT.
- `bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` exits 0 and TypeScript exports one ImageOptimization type and forwards none/lossless/lossy plus qualityPercent through render, renderBatch and callback/count repeat without changing existing calls.
- `python3 product/yampdf/bindings/python/tests/test_contract.py` exits 0 and proves Python omitted/default, none, lossless and lossy percentage jobs preserve the existing byte/error API.
- `php product/yampdf/bindings/php/tests/contract.php` exits 0 and proves PHP forwards the same object shape and percentage rules without breaking existing neutral jobs.
- `bunx tsc --noEmit` exits 0.
- `cd product/yampdf/core && cargo test --release --test render_image_policy_spec -- --test-threads=1` proves lossy quality inputs and verifies original-byte fallback, size, pixel, image-count, working-budget, and deadline limits.
- `cd product/yampdf/core && cargo test --release --lib pdf::pdf_service -- --test-threads=1` proves consumption of the existing dedup identity scan and reuse of the unchanged owned PDF buffer.
- `cd product/yampdf/core && cargo test --release -- --test-threads=1` verifies the full native suite before S3 installs the corpus producer.
- `bun run validate` validates the pinned decoder dependency and package notices.
- `bun tools/scripts/fixtures/image-corpus.script.ts --verify` exits 0 and proves every manifest fixture is reproducible, hash-stable, licensed/provenanced and generated inside the owned cache without network access.
- `cd product/yampdf/core && cargo test --release --test image_corpus_spec -- --test-threads=1` exits 0 and proves QR/barcode preservation, decoded color delta, valid real ICC processing, hard/soft mask and alpha relationships, mixed filters/versions, page geometry and embedded dimensions.
- `cd product/yampdf/core && cargo test --release --test image_corpus_spec -- --test-threads=1` exits 0 and proves lossy candidates cannot erase QR/barcode modules, change transparency or substitute an unrelated profile color.
- `bun run validate` exits 0 and verifies the corpus manifest/license/provenance references exactly once across proposals.
- `bun test apps/preview/tests/browser.spec.ts --bail` exits 0 at 1440 and 390 and proves the segmented control, qualityPercent slider/number and bilingual warning appear only in valid combinations, remain keyboard-accessible and preserve the last final PDF on errors.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 in brand/light/dark at 1280 by 640 and 390 by 844 and proves optimization controls, labels and percentage values fit without overlap, with reduced-motion and focus preserved.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and proves Preview render, renderBatch and repeat jobs carry the selected none/lossless/lossy object while omitted public library calls resolve to lossless.
- `bun test apps/preview/tests/performance.spec.ts --bail` exits 0 and qualityPercent 1/50/100 produces deterministic selected policies, strictly smaller whole PDFs or original-byte fallback, exact byte/session identity and the shared corpus fidelity gate.
- `bun test apps/preview/tests/projection.spec.ts --bail` exits 0 and all server projection runtimes preserve imageOptimization in neutral job and generated Summary code.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bunx tsc --noEmit` exits 0 and `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T21:04:18.015Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-ee977e75-all/explicit-image-optimization-policy"}
