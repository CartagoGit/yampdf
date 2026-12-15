---
id: x-4713bb89
title: "Keep the template selector inside the desktop toolbar"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:21:07.291Z
shipped-in:
  - "b7356c6a9788"
---

# x-4713bb89 — Keep the template selector inside the desktop toolbar

## goal

Keep the template selection and Render PDF controls distinct when the toolbar has limited width.

## why

The settled 1280px toolbar in exact GitHub run 48832822185 had a template control right edge of 442.765625 and a Render PDF left edge of 430.5. The inner selector retained a fixed minimum even after its flex parent narrowed.

## non-goals

- Keep the toolbar controls, template content and current visual assertions intact.

## slices

- global_gate: none

### S1 — Let the template field shrink within the toolbar
- **Status**: done
- **Files**: `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Allow the shell to shrink within its flex field while the render control remains fixed. Reproduce the overflow with a 160px field budget in the browser, assert real bounding boxes, then restore style attributes and retain existing toolbar/gallery assertions.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px."
  - "`bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite certifies the real runner layout."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @157606e
- ledger: {"activeMs":44683,"agent":"gpt-6.2-sol","at":"2026-12-11T17:26:47.683Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-4713bb89-S1/prevent-template-toolbar-overlap","wallMs":44683}
- shipped-in: `b7356c6a9788`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- follow-up: x-27b3e86e
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @157606e
- review-log: requested_changes by gpt-5.6-luna — The delivered merge shipped its selector change; today's failure is deterministic but belongs to the later page-window/rail interaction. Verified the slice's pressure assertion exists in the run payload; the three-viewport run cannot complete until the rail stability check tolerates the new mounting path; unmet: `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px. => fails at today's develop head on an assertion the delivered slice did not touch: measurementRailRepeatedStable (two consecutive runs, 1440px) — cycle 0 captures the viewer page top mid-layout (233.16209411621094) while cycles 1-2 settle at 233.15625, so the repeated-stability check rejects the first paint. This timing sensitivity appeared after the bounded-page-window work (baeecebc mounts pages through a new windowing path; 8612351f had stabilized the rail geometry earlier). The slice's own templateToolbarUnderPressure assertion is present and the 160px-constrained field behavior was not reached because the suite asserts rail stability first; reconcile the rail capture with the new page-window mounting (skip cycle 0 or wait for layout settle), then resubmit
- review-attribution: gpt-6.2-sol from commit 748f95d315ec names refs/heads/wip/implement/gpt-6.2-sol/x-4713bb89-S1/prevent-template-toolbar-overlap (748f95d315ecd766da8dc6687374b6a8251f65c0), opened by gpt-5.6-luna

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies all three viewports and fails on the original CSS when the field is constrained to 160px.
- `bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite certifies the real runner layout.
