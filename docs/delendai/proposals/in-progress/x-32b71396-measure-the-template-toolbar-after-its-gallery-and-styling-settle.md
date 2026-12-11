---
id: x-32b71396
title: "Measure the template toolbar after its gallery and styling settle"
kind: fix
status: in-progress
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:04:17.867Z
---

# x-32b71396 — Measure the template toolbar after its gallery and styling settle

## goal

Certify the actual template selector, gallery and render button geometry after switching to Templates at each supported viewport.

## why

GitHub run 48829483807 failed `templateLibraryVisible` at 1280 CSS pixels on 31bf0481. The test captured toolbar rectangles after a fixed delay before the gallery and fonts were ready. The same candidate passed the complete local suite and three focused local 1280px repetitions.

## non-goals

- Keep the Preview product and its final no-overlap, visible-controls and gallery assertions intact.

## slices

- global_gate: none

### S1 — Observe the live gallery and toolbar before testing final visual geometry
- **Status**: pending
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Poll current gallery nodes for actual image readiness. Observe the visible toolbar, fonts and its finite animations before capturing rectangles. Retain the final overlap assertion and include the measured edges in its failure diagnostic.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels."
  - "`bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite exercises the same test."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @f0257bc

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels.
- `bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite exercises the same test.
