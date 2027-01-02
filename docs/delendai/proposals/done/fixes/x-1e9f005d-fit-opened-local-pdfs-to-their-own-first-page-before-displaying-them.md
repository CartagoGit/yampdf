---
id: x-1e9f005d
title: "Fit opened local PDFs to their own first page before displaying them"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:54:50.519Z
shipped-in:
  - "5d36e83b8"
---

# x-1e9f005d — Fit opened local PDFs to their own first page before displaying them

## goal

Center local landscape or portrait files on the first frame even after a manual zoom or while the draft iframe owns the viewer.

## why

A 390px phone opening a landscape original after a portrait contract inherits the previous scale and shows a 458px canvas in a 348px viewer.

## non-goals

- Preserve existing explicit zoom controls, PDF contents and local file privacy.

## slices

- global_gate: none

### S1 — Use the actual visible viewport to fit local files and test their first visible frame
- **Status**: done
- **DependsOn**: [x-f2cbd7c6, x-1abf932e, x-9c311ab3]
- **Files**: `apps/preview/src/client/components/pdf-viewer.controller.ts`, `apps/docs/tests/gallery-selection.spec.ts`, `apps/preview/src/browser/static-studio.service.ts`, `apps/preview/src/client/pdfview.ui.ts`, `apps/preview/src/client/local-pdf-open.ui.ts`
- **Gate**: type
- **Decisions**: Route first-page placement through the existing PDF layout. Do not rely on a delayed repaint or download local bytes.
- acceptance:
  - "Run `bun test apps/docs/tests/gallery-selection.spec.ts` with a real local PDF from a portrait and draft context."
  - "Run `bun run validate` and the targeted native local PDF checks."
- shipped-in: `39fb96e79c08`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5d36e83b8, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 2/2: (1) local-fit-final.log reports gallery-selection pass; the test opens the generated landscape PDF both from gallery PDF and draft contexts at 390, 1280, and 1440 … (2) GitHub pr.yml run 52845227737 succeeded on exact integrated SHA 5d36e83b8. native-fit-regression.log records 7/7 including local PDF reader and Fit Document; l… — Independent review approved: local PDF inspection now carries first-page geometry into transactional fitting, measures the visible parent while the draft is shown, and restores the previous zoom on return. Existing portrait/draft-to-landscape tests pass across phone and desktop dimensions.

## acceptance

- Run `bun test apps/docs/tests/gallery-selection.spec.ts` with a real local PDF from a portrait and draft context.
- Run `bun run validate` and the targeted native local PDF checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":437282,"agent":"gpt-6.3-astra","at":"2026-12-30T20:54:57.444Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1e9f005d-all/local-fit","wallMs":437282}
