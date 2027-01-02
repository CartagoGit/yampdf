---
id: x-226884bd
title: "Make mobile Preview merge-action reachability failures diagnosable"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T15:49:41.354Z
shipped-in:
  - "64cf168f4935"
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
- **Status**: done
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
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- criterion-evidence: 1 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- criterion-evidence: 2 pass apps/preview/tests/capabilities.spec.ts @6abbe59
- review-log: approved by gpt-5.6-luna — verified at 64cf168f4935, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 3/3: (1) retained pinned Chromium capabilities receipt reports 6 pass, 0 fail, 84 assertions across 1440x900, 1280x640, and 390x844 matrices; hosted preview-suite also … (2) the same retained test run exercises the synthetic overflow:clip fixture and asserts the clipping ancestor diagnostic while preserving the normal layout assert… (3) bun run validate passed; git diff of 64cf168f4935 is limited to apps/preview/tests/capabilities.spec.ts, with no CSS or production runtime changes — Independent gpt-5.6-luna review in G42. Exact source 64cf168f4935 reviewed. Retained literal Chromium evidence is 6/6 with 84 assertions; synthetic clipping diagnostics are exercised and the fixture is removed in finally. Validate passed. Approval is scoped to this diagnostic test slice; no release certification claim.

## acceptance

- Run `bun test apps/preview/tests/capabilities.spec.ts --bail` for the pinned Chromium matrix including 390x844 brand; retain comparable host and hosted receipts.
- Run the focused synthetic clipping scenario in apps/preview/tests/capabilities.spec.ts and prove that the assertion still fails and reports the responsible constraint.
- Run `bun run validate` and confirm no CSS or production runtime changes in this diagnostic slice.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T15:50:02.169Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-226884bd-all-G2/work"}
