---
id: f-db94e34a
title: "Merge 150,000 or more PDFs with bounded file-backed resources"
kind: feat
status: done
type: proposal
track: core
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T23:20:03.875Z
shipped-in:
  - "173ef6f589cd"
  - "45e49e4346623f9c1ad339d540de94ec87680a78"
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
- **Status**: done
- **Files**: `new:product/yampdf/core/tests/bulk_merge_benchmark_spec.rs`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Generate reproducible synthetic PDFs with varied page geometry and representative images; pin corpus seed/inputs and measure order, count, input/output bytes, wall time and peak RSS. Use qpdf as an independent reader in the existing toolbox; retain output measurements with environment and profile. Gate presubmit on small deterministic counts, opt into 160,000 documents for release evidence.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec` exercises the small deterministic corpus and records the resource counters."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec -- --ignored --nocapture` runs the recorded 160,000-file benchmark."
- ledger: {"activeMs":411851,"agent":"gpt-6.2-sol","at":"2026-12-11T00:21:21.851Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-db94e34a-S1/bulk-merge-benchmark","wallMs":2569851}
- shipped-in: `6b93c9adb1f4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 173ef6f589cd, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 2/2: (1) small_bulk_merge_is_reproducible_ordered_and_keeps_image_samples 1 passed 0 failed, in the review worktree AFTER merging origin/develop (so against 173ef6f5's … (2) both opt-in benchmarks pass (199s): bulk_merge_profile seed=0x59414d5044460001 count=160000 input=96,960,000B output=65,150,662B gen=11684ms merge=22249ms elap… — Both criteria verified in the review worktree against the re-delivery 173ef6f589cd (my origin/develop merge included it before the runs): deterministic small corpus with pinned seed records order/count/bytes/wall/RSS, and the opt-in 160k benchmarks ran to completion with full resource counters. validate PASS
- review-attribution: gpt-6.2-sol from commit 173ef6f589cd names refs/heads/wip/implement/gpt-6.2-sol/f-db94e34a-S2/bounded-file-backed-merge (173ef6f589cd7094402127c9b76bfdf2b2403526), opened by gpt-5.6-luna

### S2 — Stream ordered inputs to an atomic bounded native destination
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `docs/quality.md`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/io/save_service.rs`, `product/yampdf/core/src/pdf/image_dedup_service.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/bounded_pdf_writer_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/tests/bulk_merge_benchmark_spec.rs`
- **Gate**: e2e
- **Decisions**: Use one import/remapping implementation with in-memory and file-backed output sinks. Bound descriptors, individual packed and parsed document size, retained object data, output scratch bytes, and completion time, releasing each source after its objects are imported. Keep accepted stream bytes and inherited page display semantics unchanged. Write to a private same-filesystem staging file and publish only a validated complete PDF with explicit overwrite handling. Retain indexed diagnostics, support cancellation, and clean staging files on failure.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --lib pdf::pdf_service -- --test-threads=1` verifies ordering, inherited geometry and image parity, cancellation/deadline, resource caps, late invalid inputs, complete atomic publication and cleanup."
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --test bulk_merge_benchmark_spec bulk_merge_160000_regular_files -- --ignored --nocapture` runs the seeded 160,000-file benchmark and independent qpdf validation."
- shipped-in: `173ef6f589cd`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 173ef6f589cd, validate exit 0 and tests 28/28 claimed, no recorded run cited; acceptance 2/2: (1) 27 passed 0 failed (4.55s) exit 0 (2) 1 passed 0 failed (172.65s): bulk_file_merge_profile seed=0x59414d5044460001 count=160000 input=96,960,000B output=69,058,059B elapsed=165287ms peak_rss=67,528… — Both criteria verified in the review worktree: the bounded file-backed merge keeps ordering/geometry/image parity with cancellation, caps, late-invalid and atomic publication covered by 27 lib tests, and the seeded 160k regular-file benchmark passes with independent qpdf validation at a 67MB peak RSS
- review-attribution: gpt-6.2-sol from commit 173ef6f589cd names refs/heads/wip/implement/gpt-6.2-sol/f-db94e34a-S2/bounded-file-backed-merge (173ef6f589cd7094402127c9b76bfdf2b2403526), opened by gpt-5.6-luna

### S3 — Expose ordered file-backed merge on the native worker
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/src/transport/mod.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/src/transport/bulk_merge_request.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `docs/planning/03-api-contract.md`, `product/yampdf/core/README.md`
- **Gate**: e2e
- **Decisions**: Expose a separate framed JSON mergeFiles operation for ordered local PDF paths and a native destination. Keep the existing bytes and path merge responses compatible. Define all worker resource limits in the neutral schema and make an optional deadline lower the native ceiling. Return only the published destination in the worker frame. Express the cooperative deadline and the retained-graph estimate accurately. SDK shims share this contract in subsequent slices.
- acceptance:
  - "`cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --test worker_contract_spec` verifies the bounded request, exact order, atomic output, overwrite refusal and untouched prior output on late failure."
  - "The packaged yampdf-worker consumes one mergeFiles JSON request through standard input, returns the exact destination and produces a qpdf-validated ordered PDF without carrying PDF bytes on the transport."
- shipped-in: `8bc4995023f4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 45e49e434662, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 2/2: (1) 15 passed 0 failed (5.97s) exit 0, including the mergeFiles bounded-request, exact-order, atomic-output, overwrite-refusal and untouched-prior-output tests (2) bun run package built yampdf-linux-x64-0.19.0-slim.tar.gz and bun run smoke exit 0: the packaged MCP archive examples (php/python/ts/c/js/go/java) each produce… — Both criteria verified in the review worktree: the worker contract suite proves the bounded mergeFiles request semantics (order, atomic output, overwrite refusal, untouched prior output on late failure), and the packaged-artifact smoke proves the real packaged worker consumes the JSON request and returns a qpdf-validated ordered result with no network or cache
- review-attribution: gpt-6.2-sol from commit 45e49e434662 names refs/heads/wip/implement/gpt-6.2-sol/f-db94e34a-S4/typed-file-merge-sdk-adapters (45e49e4346623f9c1ad339d540de94ec87680a78), opened by gpt-5.6-luna

### S4 — Expose ordered atomic local file merge in the five SDKs
- **Status**: done
- **DependsOn**: [S3]
- **Files**: `product/yampdf/bindings/README.md`, `product/yampdf/bindings/dotnet/smoke/Program.cs`, `product/yampdf/bindings/dotnet/src/InlinePdfLimits.g.cs`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/go/inline_limits.go`, `product/yampdf/bindings/php/capability.json`, `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/src/InlinePdfLimitsConstant.php`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/python/src/yampdf/__init__.py`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/src/yampdf/inline_pdf_limits_constant.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `product/yampdf/core/contract/job.schema.json`, `tools/scripts/bindings/inline-pdf-limits.script.ts`, `tools/scripts/package/smoke-install.script.ts`
- **Gate**: e2e
- **Decisions**: Keep path and byte APIs stable and add typed mergeFiles methods over the existing worker. Preserve raw caller-relative path semantics by invoking the pure file operation in the caller's working directory. Generate timeout defaults from the neutral contract and verify exact ordered page geometry, no-clobber, and installed consumers.
- acceptance:
  - "`bun test product/yampdf/bindings/ts --bail` proves typed path input, ordered atomic output, overwrite refusal and ESM/CommonJS declarations."
  - "`bun tools/scripts/bindings/test-bindings.script.ts` proves Python and PHP file merge with stable errors and previous bytes preserved."
  - "`bun run package` and `bun run smoke` prove fresh Node 18 ESM/CommonJS, Go and installed NuGet consumers can use the same local-only native worker and ordered file merge."
  - "`bun run typecheck` and `bun run validate` pass and SDK file-merge timeout defaults match the neutral schema."
- shipped-in: `45e49e434662`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 45e49e434662, validate exit 0 and tests 88/88 claimed, no recorded run cited; acceptance 4/4: (1) 57 passed 0 fail (284 expects) exit 0 in the review worktree AFTER merging origin/develop (so against 45e49e434662's tree); the earlier single failure was the … (2) ALL PASS exit 0, same tree: cross-binding merge parity TS/Python/PHP path+bytes match the worker (3 ordered pages and boxes verified in memory); file merge ret… (3) package exit 0 (yampdf-linux-x64-0.19.0-slim.tar.gz); smoke exit 0, same tree: Node v24.16.0 module and commonjs renders packaged Sass/SCSS and merges local fi… (4) typecheck exit 0; validate PASS exit 0, same tree; the SDK file-merge timeout defaults were exercised by the binding contract tests (TS 57) which classify time… — All four criteria verified in the review worktree against the re-delivery 45e49e434662 (my origin/develop merge included it before the runs): TS binding 57/57, bindings ALL PASS with cross-binding merge parity, package+smoke prove Node/Go/NuGet consumers merging through the same local-only worker with ordered file merge, and typecheck/validate green with timeout defaults exercised through the neutral-schema contract tests updated by this delivery
- review-attribution: gpt-6.2-sol from commit 45e49e434662 names refs/heads/wip/implement/gpt-6.2-sol/f-db94e34a-S4/typed-file-merge-sdk-adapters (45e49e4346623f9c1ad339d540de94ec87680a78), opened by gpt-5.6-luna

## acceptance

- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec` exercises the small deterministic corpus and records the resource counters.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --test bulk_merge_benchmark_spec -- --ignored --nocapture` runs the recorded 160,000-file benchmark.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --lib pdf::pdf_service -- --test-threads=1` verifies ordering, inherited geometry and image parity, cancellation/deadline, resource caps, late invalid inputs, complete atomic publication and cleanup.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --test bulk_merge_benchmark_spec bulk_merge_160000_regular_files -- --ignored --nocapture` runs the seeded 160,000-file benchmark and independent qpdf validation.
- `cargo test --manifest-path product/yampdf/core/Cargo.toml --release --locked --test worker_contract_spec` verifies the bounded request, exact order, atomic output, overwrite refusal and untouched prior output on late failure.
- The packaged yampdf-worker consumes one mergeFiles JSON request through standard input, returns the exact destination and produces a qpdf-validated ordered PDF without carrying PDF bytes on the transport.
- `bun test product/yampdf/bindings/ts --bail` proves typed path input, ordered atomic output, overwrite refusal and ESM/CommonJS declarations.
- `bun tools/scripts/bindings/test-bindings.script.ts` proves Python and PHP file merge with stable errors and previous bytes preserved.
- `bun run package` and `bun run smoke` prove fresh Node 18 ESM/CommonJS, Go and installed NuGet consumers can use the same local-only native worker and ordered file merge.
- `bun run typecheck` and `bun run validate` pass and SDK file-merge timeout defaults match the neutral schema.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-10T23:20:07.222Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-db94e34a-all/bounded-file-backed-pdf-merge"}
