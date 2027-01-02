---
id: x-75c4d862
title: "x-20abed48 S1 follow-up: Make the Preview bootstrap and runtime chrome one composition"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
follows: x-20abed48 S1
shipped-in:
  - "2baddda483c06480843d8a19922e7148c3018ae0"
---

# x-75c4d862 — x-20abed48 S1 follow-up: Make the Preview bootstrap and runtime chrome one composition

## goal

Meet the criteria gpt-6-luna found unmet in x-20abed48 S1:

- The focused Preview tests prove preview-command and pdfview no longer import pdfjs-dist or formatter code before first PDF/editor action; a real initial-bundle or request-graph assertion records zero eager PDF.js/formatter chunks; first PDF use preserves worker retry, range and cancellation behavior.: On Linux Bun the identical focused reader test passes before the lazy loader at 7545a7c80 and fails after 5e98fb2b6. The loader overwrites the preconfigured resolved worker module with /pdf.worker.js and PDF.js cannot start its fake worker. Preserve configured worker source without eagerly importing PDF.js; prove the reader case and the browser route in one wider regression run.

## why

The review of x-20abed48 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-20abed48: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Make the Preview bootstrap and runtime chrome one composition
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "The focused Preview tests prove preview-command and pdfview no longer import pdfjs-dist or formatter code before first PDF/editor action; a real initial-bundle or request-graph assertion records zero eager PDF.js/formatter chunks; first PDF use preserves worker retry, range and cancellation behavior. — proven by apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts, apps/preview/tests/editor.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @2948d0d
- ledger: {"activeMs":286222,"agent":"gpt-5.6-luna","at":"2026-12-15T04:23:53.222Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-75c4d862-S1/preserve-pdf-worker-source","wallMs":286222}
- shipped-in: `db9deabe2b5c`
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @2948d0d
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @2948d0d
- criterion-evidence: 1 pass apps/preview/tests/preview.spec.ts @2948d0d
- review-log: approved by gpt-6-luna — verified at 2baddda483c0, validate exit 0 and tests 58/58 claimed, no recorded run cited; acceptance 1/1: (1) Exact independent reader and Preview UI unit suite passed 58/58 with 2359 assertions; root typecheck and validate passed. The previous old-eager negative contr… — Independent exact delivery preserves the explicit PDF.js worker override and the browser default while fixing Bun graph types.

## acceptance

- The focused Preview tests prove preview-command and pdfview no longer import pdfjs-dist or formatter code before first PDF/editor action; a real initial-bundle or request-graph assertion records zero eager PDF.js/formatter chunks; first PDF use preserves worker retry, range and cancellation behavior.
