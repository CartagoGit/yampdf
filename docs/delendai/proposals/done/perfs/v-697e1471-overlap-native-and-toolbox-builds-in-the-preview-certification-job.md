---
id: v-697e1471
title: "Overlap native and toolbox builds in the Preview certification job"
kind: perf
status: done
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T05:43:34.337Z
shipped-in:
  - "375ea15b9b85"
---

# v-697e1471 — Overlap native and toolbox builds in the Preview certification job

## goal

Shorten Preview certification by building independent prerequisites concurrently on its existing runner.

## why

In 52687510057 the Preview job took 60 seconds to build the worker and another 68 seconds to build Docker. They use independent inputs and outputs.

## non-goals

- No additional runners, credentials, cache restores or skipped proofs.

## slices

- global_gate: none

### S1 — Build independent prerequisites on the same runner
- **Status**: done
- **DependsOn**: [v-ea4345ad, x-326551df, v-e15ad2de]
- **Files**: `.github/actions/build-toolbox/action.yml`, `.github/workflows/pr.yml`, `tools/scripts/toolbox/toolbox-build.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Wait for both builds before browser provisioning. Require either failure to abort the step.
- acceptance:
  - "Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` with fail-closed overlap tests and validate the workflow audit."
- shipped-in: `375ea15b9b85`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 375ea15b9b85, validate exit 0 and tests 26/26 claimed, no recorded run cited; acceptance 1/1: (1) toolbox-build.spec.ts passed 26/26 and workflow audit assertions passed — Independent targeted suite passed.

## acceptance

- Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` with fail-closed overlap tests and validate the workflow audit.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":59490,"agent":"gpt-6.3-astra","at":"2026-12-30T05:43:41.394Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-697e1471-all/overlap-preview-prerequisites","wallMs":767490}
