---
id: f-977a0813
title: "Opt in to exact high-volume file-backed PDF repetition"
kind: feat
status: review
type: proposal
track: core
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T12:52:12.912Z
shipped-in:
  - "a99d5b54d985"
---

# f-977a0813 — Opt in to exact high-volume file-backed PDF repetition

## goal

Allow explicitly requested high-volume identical copies to produce a complete PDF, with the ordinary page ceiling as the default and one clear diagnostic for callers who need more.

## why

The owner needs jobs such as 200,000 identical copies. The current native byte-returning repeat creates an in-memory object map and caps it at 100,000 pages. A separate bounded file-backed implementation can reuse the existing importer, writer, and atomic output machinery, and export the exact result without treating the browser raster window as the document.

## non-goals

- Do not weaken the existing default repeat cap or silently reduce, sample, or overwrite requested output.
- Do not claim 200,000 independently rendered data rows or implement a second PDF engine.
- Do not require every file-backed caller to retain a complete PDF buffer in memory or expose arbitrary server-side paths through the Preview API.

## slices

- global_gate: none

### S1 — Write exact large repeats through the bounded PDF output machinery
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bounded_pdf_writer_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/large_repeat_service.rs`, `new:product/yampdf/core/tests/large_repeat_spec.rs`
- **Gate**: e2e
- **Decisions**: Render or import the identical source once and reuse shared resources across written pages. Reuse bounded writer and atomic staging mechanisms. Use checked count and page multiplication, bounded page-tree fanout, preserved geometry and cancellation with clean scratch removal. Establish measured resource costs and independent page-count, ordering and PDF validity evidence for 200,000 copies of a two-page original, totaling exactly 400,000 pages. Preserve simple URI annotations and direct intra-document destinations within each copy. Unsupported annotation kinds and page-bound references return an explicit unsupported-capability diagnostic.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test large_repeat_spec -- --test-threads=1` verifies ordering, geometry, invalid input, explicit limits, deadline/cancellation and untouched previous output."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test large_repeat_spec -- --ignored --nocapture` writes 200,000 copies of a two-page original for exactly 400,000 pages. The toolbox qpdf independently checks count and syntax and verifies every alternating content reference. The run records elapsed time, scratch use, output bytes and peak writer RSS."
- ledger: {"activeMs":1828542,"agent":"gpt-6.2-sol","at":"2026-12-12T14:16:14.542Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-977a0813-S1/opt-in-to-exact-high-volume-file-backed-pdf","wallMs":1828542}
- shipped-in: `a99d5b54d985`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at a99d5b54d985, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in this review unit: 6 passed, 0 failed (1 ignored = the heavy proof), exit 0 (1.15s) — ordering, geometry, invalid input, explicit lim… (2) Ran exactly as declared (heavy, in this review unit): PASS, exit 0 (60.62s). Recorded profile line: copies=200000 pages=400000 shared_objects=3 page_tree_nodes… — Independent reviewer (implementer gpt-6.2-sol). The delivery writes bounded file-backed large repeats with exact page counts: the ordinary suite proves ordering, geometry, invalid input, explicit limits, deadline/cancellation and untouched previous output, and the heavy proof writes 200,000 exact two-page copies (400,000 pages) in 1.465s of writer time with a 67MB bounded scratch equal to the output size and a 9.9MB peak writer RSS, with qpdf independently checking count, syntax and every alternating content reference.

### S2 — Expose a single explicit large-repeat option and diagnostic through the worker
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/render/planner_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `docs/planning/03-api-contract.md`, `product/yampdf/core/build.rs`, `libs/native/native.helper.ts`, `apps/preview/src/client/document-state.model.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: Enable file-backed repeat only through explicit repeat.allowLargeOutput and a local outputPath in the worker. Keep one neutral default page limit for byte jobs and existing Preview consumers. Without opt-in, requests above the default return requested copies/pages, the default limit and opt-in guidance without producing a reduced PDF. Preserve framed stdout and bounded per-run deadlines and cancellation, and return the published path, exact page count and byte length. Preview draft and final HTTP render routes refuse file-backed repeat before starting a worker.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec` proves opt-in flag and budgets, exact file result, diagnostic guidance, no buffer on stdout and unchanged default byte behavior."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec worker_repeat_large_file_exact_count -- --ignored --nocapture` runs the pinned-engine worker through a two-page original repeated 200,000 times and verifies the local file independently with qpdf."
  - "`bun test apps/preview/tests/preview.spec.ts --bail -t 'file-backed repeat'` proves raw HTTP final and draft requests refuse local file output before changing any destination."
- criterion-evidence: 3 fail apps/preview/tests/preview.spec.ts @bac9c20
- ledger: {"activeMs":494472,"agent":"gpt-6.2-sol","at":"2026-12-12T14:59:52.472Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-977a0813-S2/opt-in-to-exact-high-volume-file-backed-pdf","wallMs":1277472}
- shipped-in: `771498610dcc`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 3 fail apps/preview/tests/preview.spec.ts @bac9c20

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test large_repeat_spec -- --test-threads=1` verifies ordering, geometry, invalid input, explicit limits, deadline/cancellation and untouched previous output.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test large_repeat_spec -- --ignored --nocapture` writes 200,000 copies of a two-page original for exactly 400,000 pages. The toolbox qpdf independently checks count and syntax and verifies every alternating content reference. The run records elapsed time, scratch use, output bytes and peak writer RSS.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec` proves opt-in flag and budgets, exact file result, diagnostic guidance, no buffer on stdout and unchanged default byte behavior.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec worker_repeat_large_file_exact_count -- --ignored --nocapture` runs the pinned-engine worker through a two-page original repeated 200,000 times and verifies the local file independently with qpdf.
- `bun test apps/preview/tests/preview.spec.ts --bail -t 'file-backed repeat'` proves raw HTTP final and draft requests refuse local file output before changing any destination.
