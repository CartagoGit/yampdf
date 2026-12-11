---
id: f-d8513a27
title: "f-78dbb354 S3 follow-up: Verify explicit consent across saved template publications"
kind: feat
status: review
type: proposal
track: product
date: 2026-12-11
follows: f-78dbb354 S3
---

# f-d8513a27 — f-78dbb354 S3 follow-up: Verify explicit consent across saved template publications

## goal

Deliver f-78dbb354 S3, which was added while f-78dbb354 was in review:

- `bun test apps/preview/tests/design.spec.ts --bail` proves saved server templates stay pending without a fresh approval, then renders and validates exact publication and exports after explicit consent in each viewport.: S3 was added while f-78dbb354 was in review
- `bun run validate` passes.: S3 was added while f-78dbb354 was in review

## why

A proposal in review never returns to work: f-78dbb354 S3 is delegated here (follow-up), so the rest of f-78dbb354 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-78dbb354: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify explicit consent across saved template publications
- **Status**: pending
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` proves saved server templates stay pending without a fresh approval, then renders and validates exact publication and exports after explicit consent in each viewport. — proven by apps/preview/tests/design.spec.ts"
  - "`bun run validate` passes. — proven by apps/preview/tests/design.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @df49e4d
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @df49e4d
- ledger: {"activeMs":56891,"agent":"gpt-6.2-sol","at":"2026-12-11T08:44:44.891Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-d8513a27-S1/exercise-server-template-consent-in-design-suite","wallMs":56891}
- shipped-in: `e3fd665e81a3`

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` proves saved server templates stay pending without a fresh approval, then renders and validates exact publication and exports after explicit consent in each viewport.
- `bun run validate` passes.
