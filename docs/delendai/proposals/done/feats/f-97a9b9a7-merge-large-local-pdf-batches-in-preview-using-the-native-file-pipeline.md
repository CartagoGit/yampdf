---
id: f-97a9b9a7
title: "Merge large local PDF batches in Preview using the native file pipeline"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T07:06:50.271Z
shipped-in:
  - "5f372990dc3fa8947f7cd2fcaa8a86b6f6285343"
  - "dcf094e7ffc7b3daae7a6bc085ceba18d7045444"
  - "ec1ee97ad"
  - "a8b6bbe035bdad72494a5931e9e25b8e71ca93db"
---

# f-97a9b9a7 — Merge large local PDF batches in Preview using the native file pipeline

## goal

Allow local Preview users to combine large ordered selections of PDFs and open or download the exact bounded file-backed result, without buffering every PDF in browser or server memory.

## why

The current browser queue is limited to 64 Base64 inputs. The native file merge independently proved 150,000 and 200,000 inputs with geometry, links and editable forms. Preview requires a separate private, streaming path and its own end-to-end capacity evidence.

## non-goals

- Make Preview itself public or let a browser supply host filesystem paths.
- Raise existing inline limits or silently execute an installed SDK selection through a different language.
- Change the source-signature policy. Signing and approval remain explicit independent operations.

## slices

- global_gate: none

### S1 — Expose the native file merge page count without parsing its output
- **Status**: done
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/src/transport/bulk_merge_request.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: type
- **Decisions**: Carry the page count already calculated by the streaming writer and the staged file byte length through the successful atomic publication. Add an opt-in includeFileMergeReceipt field to mergeFiles only. Preserve the exact historic path-only result and existing Rust and binding APIs. Keep every native budget and failure boundary.
- acceptance:
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec file_merge_` to prove the legacy path-only result, opted-in exact pages and bytes, and reject malformed or unrelated requests before file IO. Verify the ordered PDF and preserved preexisting output on failure."
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --lib bulk_merge_service` and `bun run validate` with the native bounds and atomic publication unchanged."
- ledger: {"activeMs":630129,"agent":"gpt-6.2-sol","at":"2026-12-20T03:04:58.129Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-97a9b9a7-S1-G2/merge-large-local-pdf-batches-in-preview-using","wallMs":630129}
- shipped-in: `5f372990dc3f`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 5f372990dc3f, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 2/2: (1) Independent exact-SHA rerun in the delivered checkout: 2 passed (file_merge_diagnoses_malformed_requests_before_io; file_merge_publishes_one_ordered_local_pdf_… (2) Independent exact-SHA rerun: bulk_merge_service 7 passed; bun run validate exited 0 with validate: PASS. Existing native bounds and atomic publication tests re… — Independent Luna review. Exact delivery verified; acceptance rerun offline at delivered source SHA. No S2/S3/S4 transition performed.

### S2 — Stream ordered local selections into an owned native merge and ranged result
- **Status**: done
- **Files**: `apps/preview/src/server/preview.script.ts`, `apps/preview/src/server/local-repeat-worker.service.ts`, `apps/preview/src/server/preview-pdf-response.service.ts`, `new:apps/preview/src/server/local-pdf-publication.service.ts`, `new:apps/preview/src/server/local-file-merge.service.ts`, `new:apps/preview/src/domain/file-merge-upload.model.ts`, `apps/preview/tests/merge-session.spec.ts`, `apps/preview/tests/pdf-range.spec.ts`
- **Gate**: e2e
- **Decisions**: Use an explicit loopback-only binary batch request built from Blob file parts and a compact framing manifest, avoiding eager multipart or ArrayBuffer materialization. Filenames and paths stay client-side; assign private exclusive staging paths server-side. Validate frame lengths, count, time, disk/bytes and one active merge using native caps as ceilings. Reuse cancellable worker transport and file publication lease/hash/range behavior from repeat. Guard revision and cancellation before atomic Preview publication; clean owned inputs and any unpublished output. Include real engine identity, count, bytes and SHA in the receipt. S1 implementation dependency was fulfilled at 5f372990dc3fa8947f7cd2fcaa8a86b6f6285343 with independent Luna approval event 4cc8e9f79fbad617, 9/9, validate 0; pending review projection remains separate.
- acceptance:
  - "Run `bun test apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --bail` for more than 64 inputs, known order and duplicates, exact PDF receipt/full digest, HTTP Range and HEAD, repeated interruption, stale revision, quota and invalid-document errors, prior good PDF retention and cleanup."
  - "Run `bun run typecheck` and `bun run validate`. Keep the inline path and existing file-backed repeat range behavior green."
- ledger: {"activeMs":144327,"agent":"gpt-6.2-sol","at":"2026-12-20T03:29:51.327Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-97a9b9a7-S2/merge-large-local-pdf-batches-in-preview-using","wallMs":144327}
- shipped-in: `dcf094e7ffc7`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-5.6-luna — verified at dcf094e7ffc7, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 2/2: (1) Exact replay at dcf094e7 passed 19/19 tests with 201 expect assertions using the exact offline-built worker and pinned engine; this covered ordered inputs, rec… (2) bun run validate exited 0; exact S2 replay kept inline and file-backed repeat/range paths green. Hosted non-publishing certification PR run 50575922658 succeed… — Independent Luna review of exact S2 delivery dcf094e7ffc7b3daae7a6bc085ceba18d7045444. 19/19 and 201 assertions passed. Cancellation, publication lease, immutable receipt, Range/HEAD, origin/request limits, stale revision, neutral identity, retention and cleanup verified. Hosted PR run 50575922658 succeeded without registry/Pages/deploy publication. No S3/S4 transition.
- review-log: resubmitted by gpt-6.2-sol — resubmitted; delivered again by a8b6bbe035bd; the approvals above judged the delivery it replaced
- review-log: approved by gpt-6-luna — verified at a8b6bbe035bd, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 2/2: (1) exact declared eight-path blob equivalence to candidate a8b6bbe035bdad72494a5931e9e25b8e71ca93db; current two-file acceptance replay passed 13/13 with 149 asse… (2) bun run typecheck and bun run validate both exited 0; inline and file-backed tests included in exact replay — Independently reviewed S2 at replacement candidate a8b6bbe035bdad72494a5931e9e25b8e71ca93db. All eight declared S2 paths are blob-identical between that commit and the current checkout. Exact acceptance commands passed: two-file suite 13/13 (149 assertions), typecheck, validate. Approval is of the replacement candidate, not an additional verdict for original dcf094e7.
- review-attribution: gpt-6.2-sol from commit a8b6bbe035bd names refs/heads/wip/implement/gpt-6.2-sol/f-97a9b9a7-S4-G2/merge-large-local-pdf-batches-in-preview-using (a8b6bbe035bdad72494a5931e9e25b8e71ca93db), opened by gpt-6-luna

### S3 — Add the local batch workflow to the ordered Preview merge editor
- **Status**: done
- **Files**: `apps/preview/src/client/pdf-merge.model.ts`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/styles/components/_pdf-merge.scss`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/pdf-merge-model.spec.ts`, `apps/preview/tests/browser.spec.ts`
- **Gate**: e2e
- **Decisions**: Make the local native lane explicit in the merge dialog and keep installed SDK selection honest. Keep File references and virtualize the large queue; use the shared translation and BEM/interaction models. Show progress and cancellation, represent unknown per-input geometry honestly, and restore the immutable final ranged PDF after reload. Avoid holding full output bytes or showing placeholder measurements as exact. Stage the viewer range candidate using its existing prepare/publish boundary; preserve prior view on failure and update range export identity only after successful publication. S2 implementation dependency is fulfilled by dcf094e7ffc7b3daae7a6bc085ceba18d7045444; actual independent Luna replay was 19/19, 201 assertions with exact source worker. Canonical S2 review remains pending because DelendAI cannot claim the already-held review unit; no review status is changed by this amendment.
- acceptance:
  - "Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/browser.spec.ts --bail` with real desktop and mobile fixtures. Test enablement/labels in English and Spanish, ordering, duplicate inputs, virtual queue, cancellation and retention of the previous PDF, exact Open and Download and reload restoration with 206."
  - "Run `bun run typecheck` and `bun run validate` for the shared theme and navigation model."
- ledger: {"activeMs":53074,"agent":"gpt-6.2-sol","at":"2026-12-20T04:03:56.074Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-97a9b9a7-S3/merge-large-local-pdf-batches-in-preview-using","wallMs":767074}
- shipped-in: `ec1ee97ade9c`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at ec1ee97ad, validate exit 0 and tests 41/43 claimed, no recorded run cited; acceptance 2/2: (1) Exact canonical 47ddeba5 run with release worker SHA a59f0a2e9ddf81ba3ae3bf72d24c64cad7b56749dcb3c9c5eac2742674561290, YAMPDF_HOME pinned and YAMPDF_ENGINE/YAM… (2) Exact S3 worktree ec1ee97ad: bun run typecheck passed and bun run validate passed. Owner/independent exact nine-file diff matches canonical delivery 47ddeba5. — Independent Luna review of exact S3 delivery ec1ee97ad and canonical 47ddeba5. Managed profile: pinned YAMPDF_HOME, release worker SHA a59f0a2e9ddf81ba3ae3bf72d24c64cad7b56749dcb3c9c5eac2742674561290, both engine overrides unset. Browser 41/43 with 2 declared skips and 261 assertions; model 6/6 with 35 assertions; typecheck and validate PASS. Controlled A/B showed the earlier debug-managed timeout was readiness-only: both baseline and candidate failed that slow profile, while release-managed and explicit-engine profiles passed. No S4 transition.

### S4 — Measure and certify a realistic large local Preview merge
- **Status**: done
- **DependsOn**: [S3, S2]
- **Files**: `apps/preview/tests/merge-performance.spec.ts`, `docs/quality.md`, `apps/preview/src/server/local-file-merge.service.ts`, `apps/preview/src/server/preview.script.ts`, `tools/scripts/benchmark/file-merge-stress.service.ts`, `tools/scripts/benchmark/benchmark.service.ts`, `new:libs/benchmark-contract/pdf-corpus.service.ts`, `new:libs/benchmark-contract/toolbox-evidence.service.ts`
- **Gate**: e2e
- **Decisions**: Use the pinned managed browser and native worker with synthetic ordered distinct pages. Measure upload and staging together, worker provision and identity hashing, native merge call, output hashing and input cleanup, and first visible canvas separately using optional internal onLocalMergeMetrics benchmark observations, consistent with the existing onMergeMetrics seam. Preserve public APIs and range transport. Retain output bytes, sampled process RSS and disk peaks. Exercise an opt-in 150,000-entry stress using the existing native rich corpus, framed payload admission within the unchanged 192 MiB ceiling, and the same independent full ordering, editable-form and link oracle as the native stress. Use real disk File selections in bounded browser picker batches. Public support claims must match evidence, with independent native stress receipts linked separately. Move the deterministic PDF corpus builder, native file stress profile and materializer, toolbox pins, resource arguments and cleanup evidence helpers into benchmark-contract libraries so the app test and tool runners share one source without cross-layer imports; retain existing tool exports and exact fixture bytes.
- acceptance:
  - "Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` for the normal realistic local workload and the explicit stress workload with retained process, phase, digest, page/order and range receipts."
  - "Run `bun run validate` and preserve the exact workload, platform, worker and chromium versions, ceilings and measured outcomes in the quality log."
  - "Run `bun test tools/scripts/benchmark/tests/runner.spec.ts --bail`; confirm the shared file fixture and framed 150,000-input corpus digest are unchanged by the extraction and existing tool exports remain usable."
- ledger: {"activeMs":421863,"agent":"gpt-6.2-sol","at":"2026-12-20T04:37:25.863Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-97a9b9a7-S4-G2/merge-large-local-pdf-batches-in-preview-using","wallMs":421863}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at a8b6bbe035bd, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 3/3: (1) Independent default run passed normal 2/8/32 benchmark plus 1,000 distinct ordered rich-PDF merge: 2 pass, 1 declared stress skip, 0 fail, 208 assertions. Reta… (2) Independent bun run validate exited 0 (validate: PASS). Receipt and docs/quality.md agree on Linux x64, Chromium 158.0.8127.107, worker SHA a59f0a2e9ddf81ba3ae… (3) Independent runner suite passed 21/21 with 136 assertions. Receipt confirms framed 150000-input SHA-256 dbdd5ca6fad3941cff1175ae63c1d80a4f0c42b8491ab18937d510e… — Independent Luna review of exact S4 canonical delivery a8b6bbe035bdad72494a5931e9e25b8e71ca93db and submission e0e408856. Verified exact 8 product blobs unchanged on current develop; owner submission only changed proposal review metadata. Verified retained 150,000 receipt and merged PDF hash, qpdf/pypdf full oracle summary, default 1,000 benchmark, runner suite, and validate. No product deployment or release publication.

## acceptance

- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec file_merge_` to prove the legacy path-only result, opted-in exact pages and bytes, and reject malformed or unrelated requests before file IO. Verify the ordered PDF and preserved preexisting output on failure.
- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --lib bulk_merge_service` and `bun run validate` with the native bounds and atomic publication unchanged.
- Run `bun test apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --bail` for more than 64 inputs, known order and duplicates, exact PDF receipt/full digest, HTTP Range and HEAD, repeated interruption, stale revision, quota and invalid-document errors, prior good PDF retention and cleanup.
- Run `bun run typecheck` and `bun run validate`. Keep the inline path and existing file-backed repeat range behavior green.
- Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/browser.spec.ts --bail` with real desktop and mobile fixtures. Test enablement/labels in English and Spanish, ordering, duplicate inputs, virtual queue, cancellation and retention of the previous PDF, exact Open and Download and reload restoration with 206.
- Run `bun run typecheck` and `bun run validate` for the shared theme and navigation model.
- Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` for the normal realistic local workload and the explicit stress workload with retained process, phase, digest, page/order and range receipts.
- Run `bun run validate` and preserve the exact workload, platform, worker and chromium versions, ceilings and measured outcomes in the quality log.
- Run `bun test tools/scripts/benchmark/tests/runner.spec.ts --bail`; confirm the shared file fixture and framed 150,000-input corpus digest are unchanged by the extraction and existing tool exports remain usable.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T07:06:55.235Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-97a9b9a7-all/work"}
