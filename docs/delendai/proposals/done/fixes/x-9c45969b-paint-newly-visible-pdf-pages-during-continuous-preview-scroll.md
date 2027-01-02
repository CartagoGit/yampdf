---
id: x-9c45969b
title: "Paint newly visible PDF pages during continuous preview scroll"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T13:49:04.814Z
shipped-in:
  - "5dce5b6f5b39a91dd9dcdd61ae25f16c9fa8179a"
---

# x-9c45969b — Paint newly visible PDF pages during continuous preview scroll

## goal

Render newly visible pages during a continuous scroll instead of waiting for the user to pause.

## why

The scroll handler schedules a 50 ms render by clearing the prior timer on each animation frame. Scroll events every frame continually postpone that render, leaving a newly visible page blank until input pauses. The idle raster upgrade and bounded window already serve separately.

## non-goals

- No change to the nine-canvas retention bound, PDF bytes, lazy page-window size, or ruler/zoom geometry.

## slices

- global_gate: none

### S1 — Coalesce sustained scroll without deferring work until idle
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: type
- **Decisions**: Allow one pending window timer, target the latest viewport when it fires, and preserve the current raster while work is in flight. Keep the separate crisp idle pass and revision cancellation on page/source changes.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=scroll`; demonstrate a newly exposed page paints before uninterrupted scroll ends, retained canvases stay painted on reverse scroll, and the 2000-page raster window stays bounded."
  - "Run `bun run typecheck` and `bun run validate`."
- ledger: {"activeMs":79711,"agent":"gpt-6.2-sol","at":"2026-12-30T18:35:06.711Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-9c45969b-S1/continuous-preview-scroll","wallMs":79711}
- shipped-in: `5dce5b6f5b39`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- criterion-evidence: 1 pass apps/preview/tests/performance.spec.ts @929e97d
- review-log: approved by gpt-6.3-astra — verified at 5dce5b6f5b39, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) 4 passed, 99 assertions. The new page painted within ongoing scroll, the reverse-scroll frames retained a nonblank same canvas, and the 2000-page case held the… (2) Matching TypeScript tree typechecked; validate passed on c5fdc39b4. — Reviewed the shipped change and current CI workflow. Rechecked production sources and focused suites on c5fdc39b4 for viewer and 57664d890 for Downloads. Retained local test results. No public mutation.

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=scroll`; demonstrate a newly exposed page paints before uninterrupted scroll ends, retained canvases stay painted on reverse scroll, and the 2000-page raster window stays bounded.
- Run `bun run typecheck` and `bun run validate`.

## Verification

Commit `15c7f37be530dca5fbf5056e6bfed81604478b3b` implements the coalesced window timer and retains painted canvases. The implementation and its regression test were verified again at `3cef296bc02db62f339463f4a35e004b39181098` using Bun 1.5.0 and the pinned Chromium 158.0.8127.107 on Linux x64. The browser and native worker were reused from the local cache in offline mode.

- `bun test apps/preview/tests/performance.spec.ts --test-name-pattern=scroll` passed four tests and 99 assertions. A newly exposed page painted before continuous scrolling ended, sampled reverse-scroll frames retained the same opaque canvas with ink, and the 2,000-page document retained at most nine canvases.
- `bun test apps/preview/tests/viewer-window.spec.ts apps/preview/tests/viewer-layout.spec.ts` passed eleven tests and 684 assertions, including the bounded 400,000-page browser geometry fixture.
- `bun run typecheck` and `bun run validate` passed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T13:49:12.821Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9c45969b-all/preview-continuous-scroll"}
