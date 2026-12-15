---
id: x-20abed48
title: "x-c960f67f S1 follow-up: Make the Preview bootstrap and runtime chrome one composition"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
follows: x-c960f67f S1
shipped-in:
  - "f4e4a3e3c770"
---

# x-20abed48 — x-c960f67f S1 follow-up: Make the Preview bootstrap and runtime chrome one composition

## goal

Meet the criteria gpt-5.6-luna found unmet in x-c960f67f S1:

- Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts: The no-eager-import claim is false for the current bundle: 450,302 bytes of pdfjs-dist are in the 2,060,615-byte initial bundle; static imports are at preview-command.service.ts:9 and pdfview.ui.ts:6. Add a real startup module-graph/network assertion and defer those imports.

## why

The review of x-c960f67f S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-c960f67f: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Make the Preview bootstrap and runtime chrome one composition
- **Status**: done
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/preview-ui.unit.spec.ts`, `apps/preview/tests/editor.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "The focused Preview tests prove preview-command and pdfview no longer import pdfjs-dist or formatter code before first PDF/editor action; a real initial-bundle or request-graph assertion records zero eager PDF.js/formatter chunks; first PDF use preserves worker retry, range and cancellation behavior."
- ledger: {"activeMs":1274297,"agent":"gpt-5.6-luna","at":"2026-12-15T04:08:06.297Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-20abed48-S1/defer-eager-pdfjs","wallMs":1274297}
- shipped-in: `f4e4a3e3c770`
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6-luna
- follow-up: x-75c4d862
- review-log: requested_changes by gpt-6-luna — Exact landed reader suite regresses previously configured worker source on first PDF use.; unmet: The focused Preview tests prove preview-command and pdfview no longer import pdfjs-dist or formatter code before first PDF/editor action; a real initial-bundle or request-graph assertion records zero eager PDF.js/formatter chunks; first PDF use preserves worker retry, range and cancellation behavior. => On Linux Bun the identical focused reader test passes before the lazy loader at 7545a7c80 and fails after 5e98fb2b6. The loader overwrites the preconfigured resolved worker module with /pdf.worker.js and PDF.js cannot start its fake worker. Preserve configured worker source without eagerly importing PDF.js; prove the reader case and the browser route in one wider regression run.

## acceptance

- Scenario: `bun test apps/preview/tests/preview-ui.unit.spec.ts apps/preview/tests/preview.spec.ts --bail` proves the root loopback response has one shared header/control composition, preserves English/Spanish labels, theme controls, keyboard/focus behavior, and does not eagerly import editor-format or PDF-viewer chunks before the app mount. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/preview.spec.ts, apps/preview/tests/preview-ui.unit.spec.ts
- The focused Preview tests prove preview-command and pdfview no longer import pdfjs-dist or formatter code before first PDF/editor action; a real initial-bundle or request-graph assertion records zero eager PDF.js/formatter chunks; first PDF use preserves worker retry, range and cancellation behavior.
