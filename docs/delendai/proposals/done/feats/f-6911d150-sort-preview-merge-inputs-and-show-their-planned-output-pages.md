---
id: f-6911d150
title: "Sort Preview merge inputs and show their planned output pages"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T16:30:46.568Z
shipped-in:
  - "3eb6b6a20899afbb73ed54dfb428a8da46ea304f"
---

# f-6911d150 — Sort Preview merge inputs and show their planned output pages

## goal

Help users review the exact document order and page contribution before assembling a PDF in Preview.

## why

Moving inputs individually slows larger ordered merges. Source page counts do not tell which pages each document contributes to the final artifact. Stirling PDF's documented filename sort informed the interaction. https://docs.stirlingpdf.com/Functionality/Page-Operations/

## non-goals

- No change to the API, upload limits, file-backed merge, native PDF bytes, or publication transport.

## slices

- global_gate: none

### S1 — Sort the ordered merge model and display its one-based page plan
- **Status**: done
- **Files**: `apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/pdf-merge.model.ts`, `apps/preview/src/client/styles/components/_pdf-merge.scss`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/pdf-merge-model.spec.ts`
- **Gate**: e2e
- **Decisions**: Provide explicit ascending and descending filename actions using locale-aware numeric collation and stable ties. Display range and order from the same immutable entries used for merge and SDK example inputs. Preserve manual movement, duplicate order, key focus, nested BEM and shared reduced-motion-aware reorder feedback. Files stay in the existing intake flow.
- acceptance:
  - "`bun test apps/preview/tests/pdf-merge-model.spec.ts --bail` proves order, stable case-insensitive ties and duplicate bytes, and exact planned ranges for mixed page counts."
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'merge dialog orders PDF inputs' --timeout 60000 --bail` proves keyboard sorting keeps focus, displayed page positions match row order, controls fit a 390px viewport, manual reorder still works, and the published PDF keeps its ordered geometry."
  - "`bun run typecheck` and `bun run validate` exit zero."
- criterion-evidence: 1 fail apps/preview/tests/pdf-merge-model.spec.ts @40101db
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @40101db
- ledger: {"activeMs":54385,"agent":"gpt-6.2-sol","at":"2026-12-11T16:33:30.385Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-6911d150-S1/sort-merge-inputs-and-map-output-pages","wallMs":54385}
- shipped-in: `4d30d8a42853`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/pdf-merge-model.spec.ts @40101db
- criterion-evidence: 2 fail apps/preview/tests/browser.spec.ts @40101db
- review-log: approved by mai-code-2 — verified at 3eb6b6a20899, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 3/3: (1) PDF merge model suite passed 5/5 tests with 25 assertions, including order, stable ties, duplicates and cumulative ranges. (2) Focused browser test passed 1/1 with 33 assertions and 390px viewport coverage, keyboard sort/focus, manual reorder and published PDF state. (3) bun run typecheck and bun run validate both passed. — Verified model sorting/planned ranges and the exact browser merge-dialog behavior, including 390px layout and publication geometry.
- review-attribution: gpt-6.2-sol from commit 3eb6b6a20899 names refs/heads/wip/implement/gpt-6.2-sol/f-6911d150-S1/sort-merge-inputs-and-map-output-pages (3eb6b6a20899afbb73ed54dfb428a8da46ea304f), opened by mai-code-2

## acceptance

- `bun test apps/preview/tests/pdf-merge-model.spec.ts --bail` proves order, stable case-insensitive ties and duplicate bytes, and exact planned ranges for mixed page counts.
- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'merge dialog orders PDF inputs' --timeout 60000 --bail` proves keyboard sorting keeps focus, displayed page positions match row order, controls fit a 390px viewport, manual reorder still works, and the published PDF keeps its ordered geometry.
- `bun run typecheck` and `bun run validate` exit zero.
