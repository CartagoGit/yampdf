---
id: f-db94e34a
title: "Merge 150,000 or more PDFs with bounded file-backed resources"
kind: feat
status: in-progress
type: proposal
track: core
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:20:03.875Z
---

# f-db94e34a — Merge 150,000 or more PDFs with bounded file-backed resources

## goal

Merge very large ordered file collections through the same Rust PDF object importer with bounded working memory and atomic output.

## why

Two local WSL2 x64 baselines exercise the native byte API. A corpus of 150,000 single-page inputs (87,750,000 input bytes) merged in 6.65 seconds and peaked at 1,988,180 KiB RSS. A second corpus of 160,000 one-page vector PDFs (72,622,000 input bytes) merged in 4.94 seconds, peaked at 1,442,412 KiB RSS, and produced a 33,923,406-byte PDF. Native inspection verified all 160,000 page dimensions in order; qpdf --check found no syntax or stream encoding errors and counted 160,000 pages. These are different synthetic corpora, not comparable throughput measurements or file-backed evidence. The bounded worker has much lower request and graph ceilings. QPDF (https://qpdf.readthedocs.io/en/stable/cli.html) preserves descriptor budgets, and PDFBox (https://pdfbox.apache.org/3.0/migration.html) can spool streams to a temporary cache.

## non-goals

- Do not raise binary SDK request or graph ceilings, automatically fall back to a second PDF implementation, or claim a blanket time guarantee for arbitrary documents.
- No signatures or registry publication in this proposal.

## slices

- global_gate: none

### S1 — Keep a repeatable native baseline and independent validator
- **Status**: pending
- **Files**: `new:product/yampdf/core/tests/bulk_merge_benchmark_spec.rs`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Generate reproducible synthetic PDFs with varied page geometry and representative images; pin corpus seed/inputs and measure order, count, input/output bytes, wall time and peak RSS. Use qpdf as an independent reader in the existing toolbox; retain output measurements with environment and profile. Gate presubmit on small deterministic counts, opt into 160,000 documents for release evidence.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec` exercises the small deterministic corpus and records the resource counters."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec -- --ignored --nocapture` runs the recorded 160,000-file benchmark."
- ledger: {"activeMs":411851,"agent":"gpt-6.2-sol","at":"2026-12-11T00:21:21.851Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-db94e34a-S1/bulk-merge-benchmark","wallMs":2569851}

### S2 — Stream ordered inputs to an atomic bounded native destination
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `docs/quality.md`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/io/save_service.rs`, `product/yampdf/core/src/pdf/image_dedup_service.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/bounded_pdf_writer_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/tests/bulk_merge_benchmark_spec.rs`
- **Gate**: e2e
- **Decisions**: Use one import/remapping implementation with in-memory and file-backed output sinks. Bound descriptors, individual packed and parsed document size, retained object data, output scratch bytes, and completion time, releasing each source after its objects are imported. Keep accepted stream bytes and inherited page display semantics unchanged. Write to a private same-filesystem staging file and publish only a validated complete PDF with explicit overwrite handling. Retain indexed diagnostics, support cancellation, and clean staging files on failure.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --lib pdf::pdf_service -- --test-threads=1` verifies ordering, inherited geometry and image parity, cancellation/deadline, resource caps, late invalid inputs, complete atomic publication and cleanup."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --test bulk_merge_benchmark_spec bulk_merge_160000_regular_files -- --ignored --nocapture` runs the seeded 160,000-file benchmark and independent qpdf validation."

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec` exercises the small deterministic corpus and records the resource counters.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec -- --ignored --nocapture` runs the recorded 160,000-file benchmark.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --lib pdf::pdf_service -- --test-threads=1` verifies ordering, inherited geometry and image parity, cancellation/deadline, resource caps, late invalid inputs, complete atomic publication and cleanup.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --test bulk_merge_benchmark_spec bulk_merge_160000_regular_files -- --ignored --nocapture` runs the seeded 160,000-file benchmark and independent qpdf validation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-10T23:20:07.222Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-db94e34a-all/bounded-file-backed-pdf-merge"}
