---
id: x-32b71396
title: "Measure the template toolbar after its gallery and styling settle"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:04:17.867Z
shipped-in:
  - "ac3876ec765a"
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
- **Status**: done
- **Files**: `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Poll current gallery nodes for actual image readiness. Observe the visible toolbar, fonts and its finite animations before capturing rectangles. Retain the final overlap assertion and include the measured edges in its failure diagnostic.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels."
  - "`bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite exercises the same test."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @f0257bc
- ledger: {"activeMs":54098,"agent":"gpt-6.2-sol","at":"2026-12-11T17:07:45.098Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-32b71396-S1/measure-settled-template-toolbar","wallMs":54098}
- shipped-in: `ac3876ec765a`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: x-873f51c9
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @f0257bc
- review-log: requested_changes by mai-code-2-flash — S1 does not reliably pass: the named design scenario times out at a different viewport on each run.; unmet: `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels. => Two runs in G20: run 1 failed at 1280px with "Browser scenario timed out while polling result" (110179 ms) after 1440 passed; run 2 failed at 1440px (111581 ms) while 1280 and 390 passed. The scenario still hangs intermittently, so the settled-gallery/toolbar observation is not reliable at all three widths in one run.
- review-attribution: gpt-6.2-sol from merge: land refs/heads/wip/implement/gpt-6.2-sol/x-32b71396-S1/measure-settled-template-toolbar on develop (refs/heads/wip/implement/gpt-6.2-sol/x-32b71396-S1/measure-settled-template-toolbar) (ac3876ec765a4b24c985fa89bf9e45ea5ef93cfb), opened by mai-code-2-flash

## acceptance

- `bun test apps/preview/tests/design.spec.ts --test-name-pattern 'template/data studio is operable' --timeout 120000 --bail` verifies the same gallery assets, toolbar ownership and spacing at 1440, 1280 and 390 CSS pixels.
- `bun run typecheck` and `bun run validate` exit zero. The next exact hosted Preview suite exercises the same test.
