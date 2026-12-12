---
id: f-3f838dc2
title: "f-4f76e795 S9 follow-up: Verify the published measurements and PHP example in the complete Preview suite"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-11
follows: f-4f76e795 S9
---

# f-3f838dc2 — f-4f76e795 S9 follow-up: Verify the published measurements and PHP example in the complete Preview suite

## goal

Deliver f-4f76e795 S9, which was added while f-4f76e795 was in review:

- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer.: S9 was added while f-4f76e795 was in review
- The existing browser evidence and raw SDK tests continue to pass without changes to production code.: S9 was added while f-4f76e795 was in review

## why

A proposal in review never returns to work: f-4f76e795 S9 is delegated here (follow-up), so the rest of f-4f76e795 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-4f76e795: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify the published measurements and PHP example in the complete Preview suite
- **Status**: pending
- **Files**: `apps/preview/tests/preview.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer. — proven by apps/preview/tests/preview.spec.ts"
  - "The existing browser evidence and raw SDK tests continue to pass without changes to production code. — proven by apps/preview/tests/preview.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/preview.spec.ts @c885355
- criterion-evidence: 2 fail apps/preview/tests/preview.spec.ts @c885355
- ledger: {"activeMs":42149,"agent":"gpt-6.2-sol","at":"2026-12-11T14:05:13.149Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-3f838dc2-S1/assert-final-measurements-and-php-job","wallMs":42149}
- shipped-in: `dc3450873e54`

## acceptance

- The full Preview test suite passes, including previous measurements after draft edits and the exact PHP example renderer.
- The existing browser evidence and raw SDK tests continue to pass without changes to production code.
