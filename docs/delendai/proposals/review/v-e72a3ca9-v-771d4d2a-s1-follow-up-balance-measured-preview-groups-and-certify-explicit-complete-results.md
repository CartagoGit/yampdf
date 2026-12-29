---
id: v-e72a3ca9
title: "v-771d4d2a S1 follow-up: Balance measured Preview groups and certify explicit complete results"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-29
follows: v-771d4d2a S1
---

# v-e72a3ca9 — v-771d4d2a S1 follow-up: Balance measured Preview groups and certify explicit complete results

## goal

Meet the criteria gpt-6-luna found unmet in v-771d4d2a S1:

- Use `gh run view RUN --json jobs,createdAt,updatedAt,conclusion` on an exact hosted push with full Preview selection. Compare the total build and test wall time with GitHub run 52473136587 and retain the simpler execution when the measured result does not improve the critical path.: Exact hosted run 52476853372 on 3903080edab41e5f8e5ff0e01ec0c9a9cb2f1993 completed successfully with the same 473 observed Preview test invocations. The saved comparison records Preview 485s vs 425s, active CI 515s vs 460s, and elapsed CI 567s vs 507s; remaining Preview group was 475s. The grouped workflow therefore did not improve the critical path and the acceptance line requires retaining the simpler execution. Restore single-runner Preview workflow, then retain the focused coverage and certification guards.

## why

The review of v-771d4d2a S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening v-771d4d2a: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Balance measured Preview groups and certify explicit complete results
- **Status**: review
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Use `gh run view RUN --json jobs,createdAt,updatedAt,conclusion` on an exact hosted push with full Preview selection. Compare the total build and test wall time with GitHub run 52473136587 and retain the simpler execution when the measured result does not improve the critical path. — proven by tools/scripts/ci/certification.spec.ts"
- shipped-in: `5d92746f3ad2`
- ledger: {"activeMs":85671,"agent":"gpt-6.2-sol","at":"2026-12-29T08:10:25.671Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-e72a3ca9-S1/v-771d4d2a-s1-follow-up-balance-measured-preview","wallMs":85671}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @ac4c47a

## acceptance

- Use `gh run view RUN --json jobs,createdAt,updatedAt,conclusion` on an exact hosted push with full Preview selection. Compare the total build and test wall time with GitHub run 52473136587 and retain the simpler execution when the measured result does not improve the critical path. — proven by tools/scripts/ci/certification.spec.ts
