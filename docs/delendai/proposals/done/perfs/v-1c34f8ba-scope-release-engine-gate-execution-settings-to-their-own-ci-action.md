---
id: v-1c34f8ba
title: "Scope Release Engine gate execution settings to their own CI action"
kind: perf
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T04:07:08.204Z
shipped-in:
  - "067dd485b9c15f72f6a40029f605ef0148fc06c2"
---

# v-1c34f8ba — Scope Release Engine gate execution settings to their own CI action

## goal

Change Release Engine test execution independently of runtime certification once the gate-only dependency is explicit and audited.

## why

The one-line Release Engine scheduling change 968275dba caused every runtime surface to run in both draft 52444974201 and develop CI 52445639636 because they share pr.yml. The release gate itself passed in 23 seconds in the draft and 17 seconds on develop, while Preview kept the workflow running for minutes. Preserve the broad rule for edits to shared workflow wiring and keep future gate-only changes outside that shared file.

## non-goals

- Skipping the mandatory release-engine tests, reclassifying shared workflow, runner or tooling edits, excluding Release Engine production files, or changing registry or promotion admission.

## slices

- global_gate: none

### S1 — Make the gate-only dependency and audit it explicitly
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `new:.github/actions/release-engine-checks/action.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Extract only the scheduling command into one local composite action used exclusively by the existing unconditional gate. Reuse its caller setup and single runner. Keep initial integration under the existing broad classification of pr.yml. Extend the existing workflow audit to validate the action, its single unconditional gate caller, exact suite, numeric timeout, preceding full-history checkout and failure propagation. Rejected shapes include references from a runtime or publication job, conditional execution, skipped tests or continue-on-error. Use exact-history certification fixtures to show an action-only scheduling change retains already-certified runtime surfaces while a shared workflow change or missing evidence selects all affected suites.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts` and `bun run validate`. Require the mandatory gate, exact suite and failure behavior to survive extraction, with negative fixtures covering altered callers and weakened checks."
  - "Use `gh run view` to validate the extraction in full GitHub CI, then rehearse an action-only scheduling change on an exact certified base with the same test inventory and inherited runtime evidence. Verify shared workflow edits and missing retained evidence fail closed."
- shipped-in: `067dd485b9c1`
- ledger: {"activeMs":388074,"agent":"gpt-6.2-sol","at":"2026-12-29T04:29:28.074Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-1c34f8ba-S1/scope-release-engine-gate-execution-settings-to","wallMs":1102074}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @4c87164
- review-log: approved by gpt-6-luna — verified at 067dd485b9c1, validate exit 0 and tests 97/97 claimed, no recorded run cited; acceptance 2/2: (1) Workflow audit passed; certification.spec.ts passed 97 tests and 424 assertions; validate and typecheck exited 0. The final audit requires the composite to run… (2) `gh run view 52447441688` shows the exact implementation SHA 067dd485b9c15f72f6a40029f605ef0148fc06c2 and successful full PR workflow; artifact 18114032315 is … — Independent exact review passed focused workflow and certification gates and verified the retained exact-run artifact/replay. The release-engine action stays mandatory in the unconditional gate on the exact checkout; the final override guard rejects duplicate or conditional callers, checkout ref/repository/path overrides, and weakened partial-suite commands.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts`, `bun test tools/scripts/ci/certification.spec.ts` and `bun run validate`. Require the mandatory gate, exact suite and failure behavior to survive extraction, with negative fixtures covering altered callers and weakened checks.
- Use `gh run view` to validate the extraction in full GitHub CI, then rehearse an action-only scheduling change on an exact certified base with the same test inventory and inherited runtime evidence. Verify shared workflow edits and missing retained evidence fail closed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T04:07:15.845Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-1c34f8ba-all/work"}
