---
id: x-5ff7c322
title: "Keep rendered PDF pages painted while scrolling the Preview viewer"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T20:40:24.857Z
shipped-in:
  - "c3e4ee862b5e3182642610827e1aea602dc6267c"
---

# x-5ff7c322 — Keep rendered PDF pages painted while scrolling the Preview viewer

## goal

Keep a continuous painted PDF surface at page boundaries during scroll in either direction and preserve the crisp raster at rest.

## why

The viewer replaces the raster with a placeholder whenever a completed scroll render omits a page that remains in the mounted overscan. Immediate reverse scrolling brings that page into view before the next raster is ready. Equal-size canvases are also repeatedly replaced during scroll even when the publication and raster size are unchanged.

## non-goals

- Do not replace PDF.js, alter the published PDF or extend the mounted page window to the entire document. Do not mix rasters across document revisions.

## slices

- global_gate: none

### S1 — Retain a bounded set of current-publication canvases across scroll updates
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/synthetic-pdf.helper.ts`
- **Gate**: none
- **Decisions**: Keep mounted same-document raster surfaces stable during scrolling; when new resolution arrives copy it synchronously into the existing canvas. Reclaim old rasters outside the viewport first under the existing idle pixel budget and nine-canvas bound. Raster surfaces appear at full opacity immediately; panel and empty-state motion remain independent.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=scroll` for repeated forward and reverse boundary scroll, nonblank raster continuity and bounded large document virtualization."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `15435b250ba8`
- ledger: {"activeMs":1020700,"agent":"gpt-6.2-sol","at":"2026-12-27T22:29:05.700Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-5ff7c322-S1/preview-scroll-browser-fixture","wallMs":1020700}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @ec1045f
- review-log: approved by gpt-6-luna — verified at c3e4ee862b5e, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) At delivered commit c3e4ee862b5e3182642610827e1aea602dc6267c, the exact filtered scroll command exited 0 with 4 pass, 31 filtered, 0 fail. The reverse-boundary… (2) In the current review worktree, `bun run typecheck` exited 0 and `bun run validate` exited 0. The earlier retained release-0.46 scroll fixture logs also record…

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=scroll` for repeated forward and reverse boundary scroll, nonblank raster continuity and bounded large document virtualization.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T20:40:33.499Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-5ff7c322-all/preview-scroll-flicker"}
