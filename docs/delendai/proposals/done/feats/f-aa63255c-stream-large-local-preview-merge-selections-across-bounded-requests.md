---
id: f-aa63255c
title: "Stream large local Preview merge selections across bounded requests"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T06:55:01.922Z
shipped-in:
  - "67f92e158"
  - "41af5bb3f384aabb69cbccd2324ad1df3d3d46c4"
  - "6c3a172071e67240ec906b6f536bcc18e471b4a8"
---

# f-aa63255c — Stream large local Preview merge selections across bounded requests

## goal

Allow realistic local file batches beyond the single HTTP body limit, up to existing native count and byte budgets, with explicit informed user opt-in, observable progress, cancellation and atomic PDF publication.

## why

Measured real Preview merge of 150,000 distinct PDFs succeeded with 197,362,504 framed bytes, only 3,964,088 below the 192 MiB request cap. Many normal 150,000-PDF batches cannot fit a single request. Native mergeFiles already allows 200,000 inputs, 64 MiB per file, 16 GiB aggregate bytes, 500,000 pages within its resource limits. Preview needs a bounded multi-request path for large real files. Implement after current f-97a9b9a7 measurement and staging work are integrated; preserve single-request behavior and exact native receipt.

## non-goals

- Increase native contract budgets, permit untrusted server file paths, or bypass loopback/origin protection.
- Guarantee impossible unbounded output or hold all file bytes in browser/server memory.
- Persist customer documents beyond the active owned upload/publication lifetime.

## slices

- global_gate: none

### S1 — Own staged multi-request merge batches with strict revision and cancellation
- **Status**: done
- **Files**: `apps/preview/src/server/local-file-merge.service.ts`, `apps/preview/src/server/local-pdf-publication.service.ts`, `apps/preview/src/server/preview.script.ts`, `apps/preview/src/domain/file-merge-upload.model.ts`, `apps/preview/tests/merge-session.spec.ts`, `apps/preview/tests/pdf-range.spec.ts`, `new:apps/preview/src/server/local-file-merge-session.service.ts`
- **Gate**: type
- **Decisions**: Reuse the existing single-request stageBatch bounded buffer/write/drain pipeline and native publication flow. Split the shared domain manifest validation into normal per-request and explicitly permitted native aggregate limits; parse the same big-endian count/length header once, preserving the canonical source SHA256 of header followed by ordered file bytes. Concrete protocol: POST a manifest-only binary header (<=800004 bytes) to a guarded upload endpoint, reserve one opaque owner token synchronously, validate selected revision, file sizes/count, native aggregate/path budgets and available input disk. A bounded TransformStream raw-payload writer bridges consecutive guarded PUT requests into one logical stageBatch stream using backpressure; do not concatenate or buffer whole requests. Each PUT supplies opaque token, exact next file index and group count, enforces exact actual byte length and bounded per-request 120-second existing deadline, and awaits delivery to the shared stream. The logical session uses idle expiry and cancellation rather than the single-request deadline; single request retains existing bounds and timeout. POST commit only when manifest is fully consumed, close the logical payload stream and await the existing native merge/publication receipt; share the same final revision guard and immutable publication ownership. DELETE cancellation, stale revision, failed append, valid-token wrong next index, idle timeout and server stop abort/drain before removing owned scratch; wrong unrelated token cannot disturb an active owner. Exactly one reserved/busy session including in-flight begin/append/commit, no concurrent single-request merge while owned. No caller path, no hidden extra input copies, no per-chunk base64; same full PDF export and exact running source digest. Server stop waits for owned session cleanup in existing asynchronous stop lifecycle. Test-only injectable chunk and idle budgets must not relax production caps. If the TransformStream approach cannot preserve backpressure and error ownership, extract only the existing reusable staging reader; amend scope accordingly.
- acceptance:
  - "Run `bun test apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --bail` with deliberately small injectable per-request budget and real files: multi-request order, exact digest, abort/timeout/retry, stale revision, wrong origin/session/offset, disk/native bounds, previous PDF retained, full final range export. Assert identical source SHA256 for same files on both transport lanes, no temporary-directory leak after server stop, strict aggregate/individual path and size limits and no commit after incomplete manifest."
  - "Run `bun run typecheck` and `bun run validate`."
- ledger: {"activeMs":190346,"agent":"gpt-6.2-sol","at":"2026-12-20T07:13:47.346Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-aa63255c-S1/stream-large-local-preview-merge-selections","wallMs":811346}
- shipped-in: `130aa4faf996`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-5.6-luna — verified at 67f92e158, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 2/2: (1) Independent focused run: 24 pass, 0 fail, 356 assertions. Cases pass for ordered multi-request digest/publication, cancellation/timeout/idle/stale/stop cleanup… (2) Independent typecheck exited 0 and validate PASS. — Independent Luna review of exact bounded multi-request merge sources 67f92e158 and 3d9cff39891f78dc31e54f3d409192045bc473d1 on canonical product 130aa4faf99626b12caf1be98c86a23186fa8140. No production/registry action; no heavy browser stress.
- review-log: resubmitted by gpt-6.2-sol — resubmitted; delivered again by 6c3a172071e6; the approvals above judged the delivery it replaced
- review-log: approved by gpt-6-luna — verified at 6c3a172071e6, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 2/2: (1) Exact acceptance suite passed 24/24 (356 assertions). Coverage includes ordered multi-request digest and complete range export, cancellation and timeout/idle/r… (2) bun run typecheck exited 0 and bun run validate exited 0. — Independent review at exact candidate 6c3a172071e67240ec906b6f536bcc18e471b4a8. Staged the pinned worker from the specified checkpoint and verified SHA256 30bcf9925ca8afab607bd0dcec0abc3a6ba8cb990fc8505a84f94c7248641626. Inspected delivered session routes, ownership, revision/cancellation and preflight limit behavior and the candidate changes to shared upload types. Exact focused acceptance suite passed 24/24 with 356 assertions; typecheck and validate passed. Did not rerun heavyweight 200000-file evidence. Separate exploratory combined run with unrelated PDF model suite encountered a shared temporary-directory cleanup race, so not counted as evidence or defect in the exact accepted suite.
- review-attribution: gpt-6.2-sol from commit 6c3a172071e6 names refs/heads/wip/implement/gpt-6.2-sol/f-aa63255c-S2/stream-large-local-preview-merge-selections (6c3a172071e67240ec906b6f536bcc18e471b4a8), opened by gpt-6-luna

### S2 — Expose explicit large-batch mode and progress in the merge editor
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `apps/preview/src/client/pdf-merge.model.ts`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/styles/components/_pdf-merge.scss`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/tests/pdf-merge-model.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/merge-performance.spec.ts`, `docs/quality.md`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/src/domain/file-merge-upload.model.ts`, `apps/preview/src/domain/document-publication.model.ts`, `apps/preview/src/server/local-file-merge-session.service.ts`, `apps/preview/src/server/local-file-merge.service.ts`, `apps/preview/src/server/preview.script.ts`
- **Gate**: e2e
- **Decisions**: Keep File references and virtual/paginated ordered queue, default single request and clear explicit advanced confirmation when exceeding normal body limit. Show actual total files/bytes, upload progress and cancellation, shared translated/help controls, no fake estimated page counts. Use existing theme and BEM, no hidden language substitution. For the advanced lane make bounded file groups based on shared server contract, submit only one at a time, and restore the exact final immutable publication. Benchmark a real aggregate above 192 MiB with existing rich PDF oracle; document measured host limits and times, not universal promises. Use the shared manifest builder/aggregate validator (separate normal request limit from explicitly permitted native aggregate limit). Send whole-file groups sequentially as bounded Blobs, yield between handle batches, preserve user cancel and progress by acknowledged bytes/files; derive format/limits from the same contract constants. A transport failure can restart the batch with an unambiguous error; never retry a chunk ambiguously. Keep the local queue able to retain File references up to native aggregate limits, but disable merge above the normal framed-request budget until a clearly labeled explicit per-dialog toggle is enabled. Normal below-cap selection uses the existing single request regardless of toggle. Derive framing and counts from shared domain constants without allocating a manifest on every queue check. Shared upload progress type reflects actual server acknowledgments (next file index and received bytes), transport validates token, total/count/cap and exact monotonic acknowledgment; group whole files into at most one supported request, target bounded groups from existing Blob batch size for visible progress and cancellation responsiveness. On any failure or cancellation after receiving token, issue guarded DELETE with a separate bounded cleanup signal, otherwise server idle expiry owns cleanup. Reuse shared Blob batching and ordered header. Preserve immutable publication verification; optionally expose shared native merge timing receipt actual upload/staging and worker phases alongside measured viewer load, retain existing renderDurationMs wall semantics. UI shows real generation and loading durations separately in both locales, progress bar based on acknowledged bytes only, no fake page counts. Real opt-in >192 MiB proof should reuse existing merge-200000-distinct-file shared workload if host supports actual browser workload; if resource limit blocks, record exact failure and use a measured >192 MiB valid rich corpus instead (scope amendment if new shared workload needed). Adapt shared benchmark fetch instrumentation to sum actual begin+PUT bodies and final commit, count requests and verify real progress, identity, all pages/form semantics and selected raster; preserve current deep-navigation measurements from v-1ce5b491 S2. Use separate env opt-in for >192 stress to avoid redundant 150k replays.
- acceptance:
  - "Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/browser.spec.ts --bail` verifying progress, explicit opt-in, language/theme/accessibility, reorder/duplicate, interrupted transfer and previous publication, exact download/range/reload on both lanes."
  - "Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` including opt-in actual above-192-MiB multi-request distinct PDF scenario with exact native receipt and full independent structural/form/link/page order verification."
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --timeout 60000 --bail`; prove native aggregate queue limit, default consent false and framed threshold, exact upload receipt validation, no eager file reads, and full previous/current publication preservation."
  - "Run exact real `YAMPDF_PREVIEW_MULTIREQUEST_STRESS=1 bun test apps/preview/tests/merge-performance.spec.ts --test-name-pattern "multi-request" --bail` using a corpus whose actual framed bytes exceed 192 MiB, recording upload group acknowledgments, actual range/display and full export identity with independent pypdf/qpdf proof."
- ledger: {"activeMs":138182,"agent":"gpt-6.2-sol","at":"2026-12-20T08:09:14.182Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-aa63255c-S2/stream-large-local-preview-merge-selections","wallMs":1803182}
- shipped-in: `41af5bb3f384`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 5 pass apps/preview/tests/merge-performance.spec.ts @d4fac82
- review-log: approved by gpt-5.6-luna — verified at 41af5bb3f384, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 5/5: (1) focused pdf-merge-model + browser suite passed 51/53 tests with 2 documented skips, 0 failures and 339 assertions; progress, consent, localization/theme/access… (2) merge-performance suite passed 2/4 with 2 documented opt-in stress skips, 0 failures and 224 assertions; retained exact 200k evidence covers the stress oracle (3) bun run typecheck and bun run validate both exited 0 (4) model/session/range suite passed 33/33 with 414 assertions, covering aggregate limits, consent/framing, exact acknowledgements, cancellation, cleanup, publicat… (5) retained exact stress receipt verified at .cache/yampdf/checkpoints/release-0.35.0/f-aa63255c-S2/multi-request/preview-merge-200000-distinct-file-QnSySp/summar… — Independent Luna review. Exact retained 200k evidence was checked rather than rerun per owner instruction; no concrete defect found.

## acceptance

- Run `bun test apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --bail` with deliberately small injectable per-request budget and real files: multi-request order, exact digest, abort/timeout/retry, stale revision, wrong origin/session/offset, disk/native bounds, previous PDF retained, full final range export. Assert identical source SHA256 for same files on both transport lanes, no temporary-directory leak after server stop, strict aggregate/individual path and size limits and no commit after incomplete manifest.
- Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/browser.spec.ts --bail` verifying progress, explicit opt-in, language/theme/accessibility, reorder/duplicate, interrupted transfer and previous publication, exact download/range/reload on both lanes.
- Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` including opt-in actual above-192-MiB multi-request distinct PDF scenario with exact native receipt and full independent structural/form/link/page order verification.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --timeout 60000 --bail`; prove native aggregate queue limit, default consent false and framed threshold, exact upload receipt validation, no eager file reads, and full previous/current publication preservation.
- Run exact real `YAMPDF_PREVIEW_MULTIREQUEST_STRESS=1 bun test apps/preview/tests/merge-performance.spec.ts --test-name-pattern "multi-request" --bail` using a corpus whose actual framed bytes exceed 192 MiB, recording upload group acknowledgments, actual range/display and full export identity with independent pypdf/qpdf proof.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T06:55:08.286Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-aa63255c-all/work"}
