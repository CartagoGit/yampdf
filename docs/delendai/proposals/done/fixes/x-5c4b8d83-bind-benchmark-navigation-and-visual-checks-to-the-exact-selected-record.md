---
id: x-5c4b8d83
title: "Bind benchmark navigation and visual checks to the exact selected record"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:12:10.974Z
shipped-in:
  - "62ddbf6047ec"
---

# x-5c4b8d83 — Bind benchmark navigation and visual checks to the exact selected record

## goal

Verify that switching records with a shared workload resets the visual page after the requested selection has rendered.

## why

Docs CI 52612598093 observed page two from the preceding record when two languages shared the merge workload. The URL changes before Preact commits the new record.

## non-goals

- No changes to benchmark measurements or timeouts.

## slices

- global_gate: none

### S1 — Expose the selected comparison identity and verify same-workload transitions
- **Status**: done
- **Files**: `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/benchmarks/src/components/coverage.component.tsx`, `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: type
- **Decisions**: Use stable record keys for controls and rendered sections and check both identity and visible page with the original hosted artifact.
- acceptance:
  - "Run `bun test apps/docs/tests/benchmarks.spec.ts` with verified hosted evidence and the larger local matrix."
- shipped-in: `62ddbf6047ec`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6.1-sol
- review-log: approved by gpt-6.1-sol — verified at 62ddbf6047ec, validate exit 0 and tests 22/22 claimed, no recorded run cited; acceptance 1/1: (1) Independently ran pinned Chromium benchmarks.spec.ts plus projection suite against original hosted release-0.60.0/ci-benchmarks (11/11, 170 assertions) and lar… — Inspected complete shipped stable-key selectors and rendered-record identity checks. Larger matrix contains 16 current merge/render comparisons. Offline replay verifies hosted artifact. Review-unit and tested root sources identical. Fresh full validate PASS; prior independent typecheck exit0 on unchanged benchmark files. Logs /tmp/bench-jan02-hosted.log /tmp/bench-jan02-larger.log /tmp/bench-jan02-snapshots.log /tmp/bench-jan02-validate.log.

## acceptance

- Run `bun test apps/docs/tests/benchmarks.spec.ts` with verified hosted evidence and the larger local matrix.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":430070,"agent":"gpt-6.3-astra","at":"2026-12-29T21:12:27.206Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-5c4b8d83-all/benchmark-selection","wallMs":430070}
