---
id: x-12229d94
title: "Stop the binding suite when a certification run is cancelled"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T13:02:14.609Z
shipped-in:
  - "476d3ef0bdc0f8f08acd6187dc48ebb5f409748c"
---

# x-12229d94 — Stop the binding suite when a certification run is cancelled

## goal

Release the develop certification slot when the operator cancels a superseded run, while retaining the complete binding suite for live candidates.

## why

Develop run 52298651552 kept running bindings-tier1 after ordinary cancellation and blocked the exact 0.51.0 certification run 52299261773. GitHub only advanced the exact run after force cancellation. The bindings-tier1 job uses an always() condition even though its dependencies can be tested explicitly.

## non-goals

- Changing required branch checks, skipping a required surface, changing the push concurrency policy, or publishing a registry artifact.

## slices

- global_gate: none

### S1 — Make certification cancellation stop the expensive binding job
- **Status**: done
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Make bindings-tier1 conditional on a live run. Keep its change selector and explicit core success or skip dependency checks. Keep the final certification job and its existing fail-closed surface coverage. After the frozen 0.51.0 promotion, use an independently checked disposable CI run to confirm cancellation leaves no continuing binding job.
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with a workflow regression assertion for the cancellation guard and binding dependency predicate."
  - "Run `bun run validate` and verify normal exact CI still certifies the required bindings surface."
- shipped-in: `476d3ef0bdc0`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at 476d3ef0bdc0, validate exit 0 and tests 122/122 claimed, no recorded run cited; acceptance 2/2: (1) 122/122 certification tests passed. Checked 476d3ef0bdc0 for !cancelled(), the bindings selector and core success/skip. Current independent scheduling still re… (2) validate passed. The workflow audit and certification.spec.ts check both aggregate prerequisites and fail closed for absent or cancelled evidence. — Reviewed the shipped change and current CI workflow. Ran bun test tools/scripts/ci/certification.spec.ts, workflows.script.ts, typecheck and validate on c79065de5.

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with a workflow regression assertion for the cancellation guard and binding dependency predicate.
- Run `bun run validate` and verify normal exact CI still certifies the required bindings surface.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":17258,"agent":"gpt-6.2-sol","at":"2026-12-28T13:02:20.699Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-12229d94-all/work","wallMs":1532559}
