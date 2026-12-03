---
id: f-b6e7cb9c
title: "S3 PDF backend: merge/split/inspect public API and repeat"
kind: feat
status: in-progress
type: proposal
track: s3
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T04:10:55.731Z
last-transition-id: e7965cc2-6769-4490-a0f8-524e44d9af2a
last-correlation-id: e7965cc2-6769-4490-a0f8-524e44d9af2a
last-transition-from: ready
last-transition-at: 2026-12-03T04:32:08.907Z
---

# f-b6e7cb9c — S3 PDF backend: merge/split/inspect public API and repeat

## goal

Execute roadmap S3: public merge/split/inspect through qpdf (no browser), repeat with count and host-callback data (callback runs in the SDK, never shipped to the engine), renderBatch already proven — with mixed pages, correct order, 100/1000 label economics re-verified and pure-PDF ops never starting an engine.

## why

The contract lists merge/split/inspect/repeat but the planner only executes render/renderBatch. Roadmap S3 requires the PDF backend operations without a browser, repeat identical without Chromium, and 100/1000 labels measured. qpdf 11.3 in the toolbox already proved mixed-size merge in the spike.

## non-goals

- No compose/imposition (S4)
- No rotate/extract/watermark/compress (post-v1 contract extension)
- No Rust core yet
- No publishing

## slices

- global_gate: none

### S1 — PDF backend module: merge/split/inspect via qpdf
- **Status**: pending
- **Files**: `new:core/pdf/backend.ts`, `new:core/pdf/backend.spec.ts`, `core/contract/index.ts`, `core/index.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/pdf` exits 0 with mixed-size merge, 1-based split ranges and inspect dimensions, no engine process started"

### S2 — repeat (count + host callback) and planner integration
- **Status**: pending
- **Files**: `core/planner/planner.ts`, `new:core/planner/repeat.spec.ts`, `core/README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/planner` exits 0 including repeat count=100 identical without per-item engine relaunch and callback-data repeat with cancellation cleanup"

## acceptance

- `bun test core/pdf` exits 0 with mixed-size merge, 1-based split ranges and inspect dimensions, no engine process started
- `bun test core/planner` exits 0 including repeat count=100 identical without per-item engine relaunch and callback-data repeat with cancellation cleanup
