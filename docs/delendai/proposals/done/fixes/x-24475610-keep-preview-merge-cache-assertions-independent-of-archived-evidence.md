---
id: x-24475610
title: "Keep Preview merge cache assertions independent of archived evidence"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T05:56:10.130Z
shipped-in:
  - "9234572f2"
---

# x-24475610 — Keep Preview merge cache assertions independent of archived evidence

## goal

Keep the real Preview merge no-PDF-write assertions meaningful even when the checkout has tool-owned archived evidence with inaccessible descendants.

## why

The complete Preview run at 2baddda48 passed 425 tests with eight configured skips and failed before the merge request while traversing an archived Composer cache in .cache/yampdf/checkpoints. The exact merge case passed in an isolated checkout. The collector should still detect PDFs written to any product cache, and the test should keep its explicit nonexistent and private TMPDIR checks.

## non-goals

- Change product merge behavior, file permissions, or remove the no-write assertions.
- Silently ignore access or I/O errors in product cache paths.

## slices

- global_gate: none

### S1 — Exclude only the tool-owned archive root from the cache snapshot
- **Status**: done
- **Files**: `apps/preview/tests/merge-session.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/merge-session.spec.ts --timeout 60000` passes with a controlled unreadable descendant under the checkpoint archive, and a product-cache PDF remains visible to the snapshot."
  - "`bun test apps/preview/tests/merge-session.spec.ts --timeout 60000` still proves success using nonexistent TMPDIR, no retained PDF in private TMPDIR or the product cache, exact published PDF identity, and refusal/cancellation continuity."
- criterion-evidence: 1 pass apps/preview/tests/merge-session.spec.ts @e38d2e1
- criterion-evidence: 2 pass apps/preview/tests/merge-session.spec.ts @e38d2e1
- ledger: {"activeMs":230711,"agent":"gpt-6-luna","at":"2026-12-15T06:07:37.711Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-24475610-S1/isolate-preview-merge-cache-test","wallMs":230711}
- shipped-in: `bfcdbc064654`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/merge-session.spec.ts @e38d2e1
- criterion-evidence: 2 pass apps/preview/tests/merge-session.spec.ts @e38d2e1
- review-log: approved by gpt-5.6-luna — verified at 9234572f2, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Recorded focused run @e38d2e1 and exact delivered source review. (2) Recorded focused run @e38d2e1 and exact delivered source review.

## acceptance

- `bun test apps/preview/tests/merge-session.spec.ts --timeout 60000` passes with a controlled unreadable descendant under the checkpoint archive, and a product-cache PDF remains visible to the snapshot.
- `bun test apps/preview/tests/merge-session.spec.ts --timeout 60000` still proves success using nonexistent TMPDIR, no retained PDF in private TMPDIR or the product cache, exact published PDF identity, and refusal/cancellation continuity.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T05:56:19.127Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-24475610-all-G2/isolate-preview-merge-cache-test"}
