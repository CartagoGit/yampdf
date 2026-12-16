---
id: x-27b3e86e
title: "x-4713bb89 S1 follow-up: Let the template field shrink within the toolbar"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-12
follows: x-4713bb89 S1
shipped-in:
  - "89bd22de6c67493aab6879729ce87a0b508e073e"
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
- **Status**: done
- **Files**: `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px. — proven by apps/preview/tests/design.spec.ts"
- shipped-in: `89bd22de6c67`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 89bd22de6c67, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) template-toolbar-shipped-evidence.md records the integrated 1440/1280/390 positive passes (392 pass, 1 skip, 0 fail), while template-toolbar-real-negative-veri… — Independent approval at exact integrated delivery 89bd22de6c67493aab6879729ce87a0b508e073e. Positive three-viewport evidence, controlled original-CSS negative, source identity, clean restoration, and validate PASS are recorded. The separate negative --bail process-group cleanup issue is harness evidence, not a layout failure; no rerun or integration performed.

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px.
