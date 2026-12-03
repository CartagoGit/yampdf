---
id: f-b6e7cb9c
title: "S3 PDF backend: merge/split/inspect public API and repeat"
kind: feat
status: review
type: proposal
track: s3
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T04:10:55.731Z
last-transition-id: c8762c27-a2fd-43aa-88c2-8253abae1781
last-correlation-id: c8762c27-a2fd-43aa-88c2-8253abae1781
last-transition-from: in-progress
last-transition-at: 2026-12-03T04:32:15.806Z
shipped-in:
  - "e991a2b47127"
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
- **Status**: done
- **Files**: `new:core/pdf/backend.ts`, `new:core/pdf/backend.spec.ts`, `core/contract/index.ts`, `core/index.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/pdf` exits 0 with mixed-size merge, 1-based split ranges and inspect dimensions, no engine process started"
- shipped-in: `e991a2b47127`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at e991a2b47127, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g5: bun test core/pdf exit 0, 8/8 pass 21 expects (11.6s); backend.spec.ts asserts engineRunning() unchanged per op and empty a… — qpdf-only backend verified; transient docker retry limited to status 125/signal; real failures surface PDF_INVALID with stderr

### S2 — repeat (count + host callback) and planner integration
- **Status**: done
- **Files**: `core/planner/planner.ts`, `new:core/planner/repeat.spec.ts`, `core/README.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test core/planner` exits 0 including repeat count=100 identical without per-item engine relaunch and callback-data repeat with cancellation cleanup"
- shipped-in: `e991a2b47127`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at e991a2b47127, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 1/1: (1) Reproduced in reviewer worktree g5: bun test core/planner exit 0, 15/15 pass (5.2s); repeat count=100 → inspect 100 pages in 1.39s (single render + qpdf dup, p… — count path strips repeat into base RenderJob, renders once, pdfMerge duplicates; expandRepeat wraps host callback errors as CANCELLED

## acceptance

- `bun test core/pdf` exits 0 with mixed-size merge, 1-based split ranges and inspect dimensions, no engine process started
- `bun test core/planner` exits 0 including repeat count=100 identical without per-item engine relaunch and callback-data repeat with cancellation cleanup
