---
id: v-c2c635eb
title: "Reduce large Preview file-merge staging time and first visible page latency"
kind: perf
status: done
type: proposal
track: preview
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T05:10:52.155Z
shipped-in:
  - "989e96b6f1c6c1e4acd879b6dddca370948074d5"
  - "16acff3c9b85"
---

# v-c2c635eb — Reduce large Preview file-merge staging time and first visible page latency

## goal

Improve measured Preview overhead for large local merges while preserving the native file pipeline, exact output identity, bounded memory, ordering and responsive interaction.

## why

The genuine 150,000 distinct-file rich PDF browser stress in f-97a9b9a7 produced 150,000 verified pages and 154,485,925 output bytes. Native merge took 10.513s, upload plus staging 57.624s, request-to-headers 94.789s, headers-to-first-canvas 26.819s, submit-to-first-canvas 123.787s, physical picker intake 80.568s (includes CDP/file chooser), largest heartbeat gap 2.317s and browser process tree RSS sampled peak 4,032,749,568 bytes. Receipt corpus d997aca9c168f7eb95f37fe96a7d7a503803c8f91dc2b67bf5d5a8bdb994e947, worker a59f0a2e9ddf81ba3ae3bf72d24c64cad7b56749dcb3c9c5eac2742674561290. These data identify real overhead beyond the native engine. S4 measurement/fixture reuse must land before this work is implemented. Client preparation accounted for 2.180s, with a 2.317s heartbeat gap; the current single synchronous Blob construction receives 150,000 File parts. PDF.js already disables streaming and automatic prefetch. Compare actual ranged response bytes and phase-tagged RSS instead of extrapolating from request counts.

## non-goals

- Change native file/copy/page limits, output semantics, or public merge contract as part of this performance pass.
- Claim unsupported speedups from synthetic-only or noncomparable runs.
- Introduce unbounded memory, parallel disk writes, eager rendering or hidden SDK substitutions.

## slices

- global_gate: none

### S1 — Pipeline small-file staging with bounded memory and deterministic cleanup
- **Status**: done
- **Files**: `apps/preview/src/server/local-file-merge.service.ts`, `apps/preview/tests/merge-session.spec.ts`
- **Gate**: type
- **Decisions**: Preserve the framed single request, source digest order, private paths, exclusive writes, path and byte budgets. Measure overhead, use bounded asynchronous staging for small files only if real data improves, retain streamed large-file handling, and wait for every in-flight write before cleanup or worker invocation. Abort and partial failure preserve the previous publication and cannot leak staged files.
- acceptance:
  - "Run `bun test apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --bail` on exact worker with malformed, ordered, stale, interrupted and repeated cancellation cases, including bounded parallel staging failure."
  - "Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` with the same 1,000-file and opt-in same 150,000-file corpus, record actual comparable timing and memory/disk, and require complete independent oracle. Preserve the previous result if no measured improvement; do not lower correctness thresholds."
  - "Run `bun run typecheck` and `bun run validate`."
- ledger: {"activeMs":643359,"agent":"gpt-6.2-sol","at":"2026-12-20T06:03:04.359Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-c2c635eb-S1/reduce-large-preview-file-merge-staging-time-and","wallMs":2813359}
- review-state: done
- review-implementer: gpt-6.2-sol
- shipped-in: `11cb5a424bcc`
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 989e96b6f1c6, validate exit 0 and tests 16/16 claimed, no recorded run cited; acceptance 3/3: (1) Retained exact-source run `release-0.35.0/s1-session.log` passes 16 tests / 237 assertions / 0 failures, including malformed, ordered, stale, interrupted, repe… (2) Retained evidence `s1-staging-evidence.md` and exact receipts cover 1,000 baseline/candidate and 150,000 candidate. Candidate browser receipt is validated: 150… (3) Independent `bun run typecheck` exited 0 and `bun run validate` exited 0 (`validate: PASS`) in exact review worktree. — Independent exact review of v-c2c635eb S1 owner 989e96b6 and canonical product 11cb5a424bcc5da483b8231ac8c5da28af01f06c. Exact two-file diff only adds bounded <=64KiB small-file buffers, 32 concurrent exclusive writes, immediate staging-failure cancellation and drain-before-cleanup, with three focused regression tests. Retained exact 150k browser receipt and independent oracle plus ABBA/8/16/32 direct receipts all preserve frame/output identity. Host-variable timing is reported truthfully; no unsupported end-to-end speedup claim.

### S2 — Reduce browser queue work and diagnose bounded first-page range loading
- **Status**: done
- **Files**: `apps/preview/src/client/pdf-merge.model.ts`, `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/domain/file-merge-upload.model.ts`, `apps/preview/src/client/pdf-range-source.ui.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/pdf-merge-model.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/tests/merge-performance.spec.ts`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: Separate OS/CDP file chooser timing from application queue work. Avoid rebuilding the binary framing manifest during every queue edit; use the same schema limits and one authoritative validation algorithm. Preserve immutable ordered snapshots, file references, keyboard focus, capped DOM list, truthful cancel and exact range publication. Profile document open, xref and first visible page requests and optimize bounded request scheduling or chunk geometry only with real improvement; maintain disableAutoFetch, visible page rendering, publication identity, and strict 206 validation. Do not fetch the full PDF as a shortcut. Compare a chunked, abort-aware Blob assembly (bounded batches and browser task yields) with the existing synchronous baseline before selecting the proven responsive option, preserving a standard Blob body compatible with loopback HTTP/1.1. Measure actual range response bytes, sampled phase RSS and client preparation independently. Release File references only when the publication is verified and retry/restore semantics permit.
- acceptance:
  - "Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/browser.spec.ts --bail` using exact worker and pinned browser, including both merge lanes, queue order and duplicate invariants, cancel, download/reload, deep page jumps and visible-only raster evidence."
  - "Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` with matched 1,000 and actual 150,000 input stress, report browser queue processing separately from chooser, exact ranges and sampled RSS, document open and first canvas; compare same corpus, same conditions, and verify entire output with the independent oracle. Require matched corpus/hash and retained oracle, actual response bytes and phase-tagged memory, with no change to published identity."
  - "Run `bun run typecheck` and `bun run validate`."
- ledger: {"activeMs":538518,"agent":"gpt-6.2-sol","at":"2026-12-20T06:09:06.518Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-c2c635eb-S2/reduce-large-preview-file-merge-staging-time-and","wallMs":1867518}
- shipped-in: `16acff3c9b85`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 16acff3c9b85, validate exit 0 and tests 48/50 claimed, no recorded run cited; acceptance 3/3: (1) exact model/browser suite passed 48, 2 conditional skips, 0 failures, 298 assertions after installing the exact pinned S2 native worker SHA 45c2ff8d59778efcfed… (2) matched retained baseline/chunked 150k receipts: same worker, corpus, framed input and output SHA; both 150000 pages independently verified with qpdf/pypdf ora… (3) merge-performance suite passed 2 with opt-in 150k skip, 210 assertions; typecheck and validate both passed — Independent S2 review at 16acff3c9b85. Initial browser test timeout was environment setup: the checkouts lacked the worker at the hardcoded expected target/release path, so cargo attempted a cold build. After installing the exact SHA-pinned S2 worker, standalone cleanup test passed and full model/browser acceptance passed (48 pass, 2 conditional skip, 298 assertions). Retained paired 150k receipts and output hashes independently checked; exact matching corpus/worker/output and full page oracle were verified. Performance docs report 2.946s→2.499s client prep and 3.153s→0.091s heartbeat, while stating server/worker/first-canvas/end-to-end were slower and no overall speedup is demonstrated. Default benchmark 2 pass/1 opt-in stress skip/210 assertions, typecheck and validate passed. No product edits or publication.

## acceptance

- Run `bun test apps/preview/tests/merge-session.spec.ts apps/preview/tests/pdf-range.spec.ts --bail` on exact worker with malformed, ordered, stale, interrupted and repeated cancellation cases, including bounded parallel staging failure.
- Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` with the same 1,000-file and opt-in same 150,000-file corpus, record actual comparable timing and memory/disk, and require complete independent oracle. Preserve the previous result if no measured improvement; do not lower correctness thresholds.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/preview/tests/pdf-merge-model.spec.ts apps/preview/tests/browser.spec.ts --bail` using exact worker and pinned browser, including both merge lanes, queue order and duplicate invariants, cancel, download/reload, deep page jumps and visible-only raster evidence.
- Run `bun test apps/preview/tests/merge-performance.spec.ts --bail` with matched 1,000 and actual 150,000 input stress, report browser queue processing separately from chooser, exact ranges and sampled RSS, document open and first canvas; compare same corpus, same conditions, and verify entire output with the independent oracle. Require matched corpus/hash and retained oracle, actual response bytes and phase-tagged memory, with no change to published identity.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T05:10:58.987Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-c2c635eb-all/work"}
