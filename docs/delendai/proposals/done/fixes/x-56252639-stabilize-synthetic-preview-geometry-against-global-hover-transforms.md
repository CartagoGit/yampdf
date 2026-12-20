---
id: x-56252639
title: "Stabilize synthetic preview geometry against global hover transforms"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:23:12.714Z
shipped-in:
  - "4fabfb30c60a"
---

# x-56252639 — Stabilize synthetic preview geometry against global hover transforms

## goal

Make the synthetic physical-overflow capability fixture measure its declared fractional height consistently after the first trusted click, without changing real Merge pointer behavior or the physical threshold.

## why

The two synthetic edge buttons are created at the same viewport coordinates. After the first trusted click, the pointer remains over that location; the shared button:hover rule applies transform: translateY(-1px) to the second fixture before measurement. On the hosted PR 74 replay this produced expected error <0.02 but received 0.570556640625, while the same frozen b170 push passed. The fixture should opt out of global visual hover transforms so its geometry probe tests only the intended physical boundary.

## non-goals

- Do not change global button styles, real Merge per-theme trusted-pointer behavior, click dispatch, viewport geometry, or the physical overflow threshold.
- Do not weaken the assertion, add retries or sleeps, mask a browser failure, or alter production capability/runtime code.
- Do not publish registries, deploy, or modify the frozen release candidate.

## slices

- global_gate: none

### S1 — Pin synthetic edge-fixture geometry
- **Status**: done
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: Set transform:none inline on the synthetic fixed button only. Keep the two fractional fixtures, trusted pointer path, per-theme Merge assertions and Math.abs(measurement.overflow - fixture.overflow) < 0.02 unchanged.
- acceptance:
  - "Run `YAMPDF_HOME=/home/cartago/_projects/yampdf bun test --timeout 30000 apps/preview/tests/capabilities.spec.ts -t 'small physical'` and require pass with the existing 34 assertions."
  - "Run `bun run typecheck` and `bun run validate`; confirm the diff is limited to the synthetic fixture and the proposal remains unpublished."
- shipped-in: `4fabfb30c60a`
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 4fabfb30c60a, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Executed the exact command; one selected test passed with all 34 assertions. (2) Both commands exited 0; reviewed commit 4fabfb30c60a, which adds only transform:none inline to the synthetic button. — Independent review against delivery 4fabfb30c60a, canonically landed in d57d2419a716fb100304118402cec7dbaaa39ab8. Both hosted failure logs reproduce the same 0.570556640625 delta against the 0.02 tolerance after the first trusted click. The one-line transform:none fixes the synthetic fixture geometry only; it does not alter the assertion, global styles, real Merge pointer behavior or physical threshold. The focused run took 122.85s including startup and passed 34 assertions. No source edits.

## acceptance

- Run `YAMPDF_HOME=/home/cartago/_projects/yampdf bun test --timeout 30000 apps/preview/tests/capabilities.spec.ts -t 'small physical'` and require pass with the existing 34 assertions.
- Run `bun run typecheck` and `bun run validate`; confirm the diff is limited to the synthetic fixture and the proposal remains unpublished.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":365622,"agent":"gpt-5.6-luna","at":"2026-12-20T09:23:19.134Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-56252639-all/work","wallMs":365622}
