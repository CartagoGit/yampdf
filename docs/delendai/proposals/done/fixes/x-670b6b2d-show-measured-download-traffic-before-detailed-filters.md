---
id: x-670b6b2d
title: "Show measured download traffic before detailed filters"
kind: fix
status: done
type: proposal
track: downloads
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T15:46:16.103Z
shipped-in:
  - "0d7d01e00db8"
---

# x-670b6b2d — Show measured download traffic before detailed filters

## goal

Make the first view of Downloads show a measured result and its time window, with concise source and coverage context on desktop and mobile.

## why

On the prepared 0.24.0 Docs artifact from 00b31273 (GitHub Actions 49322421940), the Spanish 390×920 view spends its first viewport on the packages menu, three filters, export, and a long coverage paragraph. The measurements sit below the fold. The No source row mixes observed availability with the timestamps of real source measurements in the same list. The corresponding English desktop and Spanish mobile layouts fit their viewport; this finding concerns information order and clarity.

## non-goals

- Adding counts from different registries, versions, or cumulative release assets.
- Changing the canonical provider data, public download totals, or JSON export and CLI filtering semantics.

## slices

- global_gate: none

### S1 — Expose comparable daily source measurements with compact controls
- **Status**: done
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/styles/downloads.scss`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Render the selected daily series headline and chart close to the title. Keep qualified measured days and date bounds visible. Reuse the current filtered report and present other source observations and methodology in an accessible collapsible section, where unavailable sources retain their separate state. Localize the full surface and keep existing theme, keyboard, reduced-motion and JSON export behavior.
- acceptance:
  - "`bun test apps/docs/tests/downloads.spec.ts --bail` proves the selected daily result is visible within the first viewport on EN1440 and ES390, no overflow, filtered totals stay aligned with the report, and unavailable providers retain their state."
  - "`bun run validate` and `bun run typecheck` pass."
- shipped-in: `0d7d01e00db8`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 0d7d01e00db8, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the g81 review worktree at the tree containing delivery 0d7d01e00db8 (ancestor of HEAD) with the pinned managed engine provisioned a… (2) Both ran exactly as declared in the same worktree: exit 0 — 'validate: PASS' and bun run typecheck. — Delivery 0d7d01e00db8 verified across downloads-view.component.tsx, downloads-copy.constant.ts, downloads.scss and the docs downloads spec: all gates first-attempt green. No defects.

## acceptance

- `bun test apps/docs/tests/downloads.spec.ts --bail` proves the selected daily result is visible within the first viewport on EN1440 and ES390, no overflow, filtered totals stay aligned with the report, and unavailable providers retain their state.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":996622,"agent":"gpt-6-luna","at":"2026-12-14T15:46:20.245Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-670b6b2d-all-G2/downloads-measurements-first","wallMs":8883622}
