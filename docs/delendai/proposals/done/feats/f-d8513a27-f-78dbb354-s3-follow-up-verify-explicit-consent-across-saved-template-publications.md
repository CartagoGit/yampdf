---
id: f-d8513a27
title: "f-78dbb354 S3 follow-up: Verify explicit consent across saved template publications"
kind: feat
status: done
type: proposal
track: product
date: 2026-12-11
follows: f-78dbb354 S3
shipped-in:
  - "c9f0bab55ceb97de8284fdd5ac8cc6601c2021e9"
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
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @df49e4d
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @df49e4d
- review-log: approved by mai-code-2 — verified at c9f0bab55ceb, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) The named projection trust/one-run consent test passed 1/1 in all themes/viewports; native HTML/CSS Preview passed 1/1 with four exact desktop/mobile en/es PDF… (2) bun run validate passed; design suite native Preview evidence was recorded and the exact consent test passed. — Verified saved-template consent and native Preview publication. The explicit consent test passed, and the native HTML/CSS Preview test passed with desktop/mobile PDF hashes.
- review-attribution: gpt-6.2-sol from commit c9f0bab55ceb names refs/heads/wip/implement/gpt-6.2-sol/f-d8513a27-S1/exercise-server-template-consent-in-design-suite (c9f0bab55ceb97de8284fdd5ac8cc6601c2021e9), opened by mai-code-2

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` proves saved server templates stay pending without a fresh approval, then renders and validates exact publication and exports after explicit consent in each viewport.
- `bun run validate` passes.
