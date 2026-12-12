---
id: x-27b3e86e
title: "x-4713bb89 S1 follow-up: Let the template field shrink within the toolbar"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-12
follows: x-4713bb89 S1
---

# x-27b3e86e — x-4713bb89 S1 follow-up: Let the template field shrink within the toolbar

## goal

Meet the criteria gpt-5.6-luna found unmet in x-4713bb89 S1:

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px.: fails at today's develop head on an assertion the delivered slice did not touch: measurementRailRepeatedStable (two consecutive runs, 1440px) — cycle 0 captures the viewer page top mid-layout (233.16209411621094) while cycles 1-2 settle at 233.15625, so the repeated-stability check rejects the first paint. This timing sensitivity appeared after the bounded-page-window work (baeecebc mounts pages through a new windowing path; 8612351f had stabilized the rail geometry earlier). The slice's own templateToolbarUnderPressure assertion is present and the 160px-constrained field behavior was not reached because the suite asserts rail stability first; reconcile the rail capture with the new page-window mounting (skip cycle 0 or wait for layout settle), then resubmit

## why

The review of x-4713bb89 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-4713bb89: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Let the template field shrink within the toolbar
- **Status**: review
- **Files**: `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px. — proven by apps/preview/tests/design.spec.ts"
- shipped-in: `89bd22de6c67`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px.
