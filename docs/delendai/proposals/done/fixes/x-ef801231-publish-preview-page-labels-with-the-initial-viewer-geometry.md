---
id: x-ef801231
title: "Publish Preview page labels with the initial viewer geometry"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T08:12:26.000Z
shipped-in:
  - "730f366ba210"
---

# x-ef801231 — Publish Preview page labels with the initial viewer geometry

## goal

Make the current document page count and page labels available on first viewer paint for ordinary and range-backed PDFs.

## why

The exact v0.19.0 hosted candidate 3b361cff failed at viewer-window.spec.ts:78 with expected 400000 and an empty total immediately after the geometry fixture became ready (Actions run 49084567312, job 150987328433). The nonempty byte and range setters both mount geometry without updating the page summary. A later async scroll/raster callback can hide the empty or stale value. f-bdc4274f/S2 delivered the affected viewer and geometry suite.

## non-goals

- Increase readiness delays, mount additional pages, change output PDF count, or weaken viewer range and memory bounds.

## slices

- global_gate: none

### S1 — Commit page counters and owned navigation before first raster
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/viewer-window.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing page summary renderer at the first synchronous geometry transition, including switching to a new buffered or range-backed PDF. Avoid extra work at resize/scroll time by updating only at existing state boundaries. Preserve count reset, keyboard focus, active page, lazy mounted windows and raster cancellation. Extend the existing synthetic geometry browser test to sample immediately after the setter in the same JavaScript turn, retaining every current window and range performance assertion.
- acceptance:
  - "`bun test apps/preview/tests/viewer-window.spec.ts --bail` proves immediate totals/active page in the same JavaScript turn for byte, range and empty publications, plus existing 400,000-page viewport navigation and bounded mounts."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/viewer-window.spec.ts @8f2bd70
- ledger: {"activeMs":455585,"agent":"gpt-6.2-sol","at":"2026-12-13T08:23:04.585Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-ef801231-S1/publish-preview-page-labels-with-the-initial","wallMs":455585}
- shipped-in: `b753168384c2`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/viewer-window.spec.ts @8f2bd70
- review-log: approved by mai-code-2-flash — verified at 730f366ba210, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Ran it once against the delivered tree (delivery 730f366ba210 is the land merge of b753168384c2; product files identical): exit 0, 1 pass / 0 fail, 23 expect()… (2) Ran each once in the review worktree: bun run typecheck (bun x tsc --noEmit) exit 0; bun run validate exit 0 with validate: PASS. — land merge 730f366ba210 = b753168384c2 product tree; spec green, typecheck green, validate green
- review-attribution: gpt-6.2-sol from commit 730f366ba210 names refs/heads/wip/implement/gpt-6.2-sol/x-ef801231-S1/publish-preview-page-labels-with-the-initial (730f366ba210f35e8353147fb7a7c67c6718712b), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/viewer-window.spec.ts --bail` proves immediate totals/active page in the same JavaScript turn for byte, range and empty publications, plus existing 400,000-page viewport navigation and bounded mounts.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T08:12:31.656Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-ef801231-all/work"}
