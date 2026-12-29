---
id: v-771d4d2a
title: "Shorten Preview certification with balanced isolated groups"
kind: perf
status: done
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T07:42:08.828Z
shipped-in:
  - "4a6bd6c5d755"
---

# v-771d4d2a — Shorten Preview certification with balanced isolated groups

## goal

Reduce the longest required certification job without reducing Preview browser or native integration coverage.

## why

GitHub run 52473136587 finished in 8m27s. Preview was the last required job, at 7m05s, with 4m38s spent testing. Its three full viewport matrix cases took 22 to 29 seconds each and the three browser acceptance cases took 14 to 19 seconds each. The prior v-3a85ff4e change parallelized eligible files within a single job; the same slow browser files still dominate that job.

## non-goals

- Removing a test or platform, weakening exact-candidate certification, sharing mutable scratch directories, using paid runner capacity, or making release/UI behavior depend on test grouping.

## slices

- global_gate: none

### S1 — Balance measured Preview groups and certify explicit complete results
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and `bun test tools/scripts/ci/certification.spec.ts`. Preserve the exact full Preview spec inventory, run its scratch-sensitive specs in isolation, and prove that any required group failure, skip or cancellation prevents exact candidate certification."
  - "Use `gh run view RUN --json jobs,createdAt,updatedAt,conclusion` on an exact hosted push with full Preview selection. Compare the total build and test wall time with GitHub run 52473136587 and retain the simpler execution when the measured result does not improve the critical path."
- shipped-in: `4a6bd6c5d755`
- ledger: {"activeMs":173785,"agent":"gpt-6.2-sol","at":"2026-12-29T07:53:19.785Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-771d4d2a-S1/shorten-preview-certification-with-balanced","wallMs":173785}
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- follow-up: v-e72a3ca9
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @9555d42
- review-log: requested_changes by gpt-6-luna — unmet: Use `gh run view RUN --json jobs,createdAt,updatedAt,conclusion` on an exact hosted push with full Preview selection. Compare the total build and test wall time with GitHub run 52473136587 and retain the simpler execution when the measured result does not improve the critical path. => Exact hosted run 52476853372 on 3903080edab41e5f8e5ff0e01ec0c9a9cb2f1993 completed successfully with the same 473 observed Preview test invocations. The saved comparison records Preview 485s vs 425s, active CI 515s vs 460s, and elapsed CI 567s vs 507s; remaining Preview group was 475s. The grouped workflow therefore did not improve the critical path and the acceptance line requires retaining the simpler execution. Restore single-runner Preview workflow, then retain the focused coverage and certification guards.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and `bun test tools/scripts/ci/certification.spec.ts`. Preserve the exact full Preview spec inventory, run its scratch-sensitive specs in isolation, and prove that any required group failure, skip or cancellation prevents exact candidate certification.
- Use `gh run view RUN --json jobs,createdAt,updatedAt,conclusion` on an exact hosted push with full Preview selection. Compare the total build and test wall time with GitHub run 52473136587 and retain the simpler execution when the measured result does not improve the critical path.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T07:42:18.313Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-771d4d2a-all/work"}
