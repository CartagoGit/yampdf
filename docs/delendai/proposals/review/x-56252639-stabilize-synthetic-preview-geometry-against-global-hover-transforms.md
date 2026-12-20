---
id: x-56252639
title: "Stabilize synthetic preview geometry against global hover transforms"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:23:12.714Z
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
- **Status**: review
- **Files**: `apps/preview/tests/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: Set transform:none inline on the synthetic fixed button only. Keep the two fractional fixtures, trusted pointer path, per-theme Merge assertions and Math.abs(measurement.overflow - fixture.overflow) < 0.02 unchanged.
- acceptance:
  - "Run `YAMPDF_HOME=/home/cartago/_projects/yampdf bun test --timeout 30000 apps/preview/tests/capabilities.spec.ts -t 'small physical'` and require pass with the existing 34 assertions."
  - "Run `bun run typecheck` and `bun run validate`; confirm the diff is limited to the synthetic fixture and the proposal remains unpublished."
- shipped-in: `4fabfb30c60a`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- Run `YAMPDF_HOME=/home/cartago/_projects/yampdf bun test --timeout 30000 apps/preview/tests/capabilities.spec.ts -t 'small physical'` and require pass with the existing 34 assertions.
- Run `bun run typecheck` and `bun run validate`; confirm the diff is limited to the synthetic fixture and the proposal remains unpublished.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":365622,"agent":"gpt-5.6-luna","at":"2026-12-20T09:23:19.134Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-56252639-all/work","wallMs":365622}
