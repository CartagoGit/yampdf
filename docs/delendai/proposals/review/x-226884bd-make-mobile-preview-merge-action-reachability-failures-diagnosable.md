---
id: x-226884bd
title: "Make mobile Preview merge-action reachability failures diagnosable"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T15:49:41.354Z
---

# x-226884bd — Make mobile Preview merge-action reachability failures diagnosable

## goal

Preserve the mobile merge control accessibility gate and record enough browser geometry to distinguish actual clipping from transient measurement when it fails in hosted CI.

## why

At a559032608, hosted workflow 49574109304 job 152647520369 reported mergeActionReachable false at 390x844 in the brand theme, with all other geometry assertions green. The relevant Preview and core source trees matched the independently tested archive. Seven local isolated repetitions passed. The retained failure establishes an intermittent qualification problem without identifying its cause.

## non-goals

- Relax the reachability assertion, hide clipped controls or silently extend deadlines.
- Change production styling before reproducing a product layout defect.

## slices

- global_gate: none

### S1 — Capture the exact scroll and clipping state of the mobile assertion
- **Status**: review
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Preserve the same reachability assertion and test matrix. Report target rectangle, viewport and clipping ancestor box, scroll position and axis, selected operation and theme on failure. If evidence confirms a render-settlement issue, wait on the observable layout state rather than a fixed sleep.
- acceptance:
  - "Run `bun test apps/preview/tests/capabilities.spec.ts --bail` for the pinned Chromium matrix including 390x844 brand; retain comparable host and hosted receipts."
  - "Run the focused synthetic clipping scenario in apps/preview/tests/capabilities.spec.ts and prove that the assertion still fails and reports the responsible constraint."
  - "Run `bun run validate` and confirm no CSS or production runtime changes in this diagnostic slice."
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- ledger: {"activeMs":95779,"agent":"gpt-6-luna","at":"2026-12-15T15:55:39.779Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-226884bd-S1/diagnose-mobile-merge-reachability","wallMs":95779}
- shipped-in: `64cf168f4935`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @6abbe59

## acceptance

- Run `bun test apps/preview/tests/capabilities.spec.ts --bail` for the pinned Chromium matrix including 390x844 brand; retain comparable host and hosted receipts.
- Run the focused synthetic clipping scenario in apps/preview/tests/capabilities.spec.ts and prove that the assertion still fails and reports the responsible constraint.
- Run `bun run validate` and confirm no CSS or production runtime changes in this diagnostic slice.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T15:50:02.169Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-226884bd-all-G2/work"}
