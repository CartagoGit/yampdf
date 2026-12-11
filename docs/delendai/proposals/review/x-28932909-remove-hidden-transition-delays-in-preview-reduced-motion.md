---
id: x-28932909
title: "Remove hidden transition delays in Preview reduced motion"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T09:38:56.995Z
---

# x-28932909 — Remove hidden transition delays in Preview reduced motion

## goal

When reduced motion is enabled, Preview opens and closes animated panels without leaving delayed visibility transitions.

## why

The shared reduced-motion rule shortens transition durations but preserves delays. The measurement rail and editor inspector retain a full visibility delay on collapse, leaving interactive content visible after its collapsed state is announced.

## non-goals

- Keep the normal-motion durations, panel layout and keyboard commands unchanged.

## slices

- global_gate: none

### S1 — Reset animation and transition delays in the existing motion override
- **Status**: pending
- **Files**: `apps/preview/src/client/styles/components/_responsive.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: lint
- **Decisions**: Reuse the shared reduced-motion media query for immediate visibility and animation. Preserve the existing normal-motion treatments and verify the computed delays using the measurement rail in the current browser test.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 90000` passes across the three viewports and verifies computed reduced-motion durations and delays."
  - "`bun run validate` passes."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @8fecf9a
- ledger: {"activeMs":165216,"agent":"gpt-6.2-sol","at":"2026-12-11T09:52:12.216Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-28932909-S1/remove-reduced-motion-delays","wallMs":165216}
- shipped-in: `37a5cc23c3a0`

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 90000` passes across the three viewports and verifies computed reduced-motion durations and delays.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T09:39:00.608Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-28932909-all/remove-reduced-motion-delays"}
