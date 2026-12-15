---
id: x-ef9cf3fb
title: "Keep Preview controls and every editor tab readable on phones"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:15:14.870Z
shipped-in:
  - "87d9f4e376f3c3dc44549454a70d087f238b0be3"
---

# x-ef9cf3fb — Keep Preview controls and every editor tab readable on phones

## goal

Give the operation label room and make all six editor tabs visible and discoverable at small viewport widths with the existing responsive editor components.

## why

Independent native-browser QA at the current Preview showed the generic panel action flex layout overriding the editor grid. At 390 pixels the selected operation control is only about 60 pixels wide, renders a clipped label, and later tabs are hidden inside a strip without scrollbar affordance. This is separate from the previous editor/toolbar overlap regression.

## non-goals

- Keep the existing editor state, operation and tab semantics, and direct Preview output/source behavior.
- Do not redesign the macro workflow or add an extra navigation framework in this fix.

## slices

- global_gate: none

### S1 — Use readable responsive action and editor tab layouts
- **Status**: done
- **Files**: `apps/preview/src/client/components/editor.component.tsx`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/components/_editor.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: Give the editor header its component-specific grid styling. Keep all six reachable tabs visible by allowing the tab row to wrap in the existing responsive component, with no overflow or detached scrollbar, consistent brand/theme tokens and nested BEM declarations. Use stable geometry assertions against physical controls after styles settle.
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` verifies all tab bounds stay visible, the operation label has usable space at 390px in both locales, and previous non-overlap contracts remain intact at 1280 and 1440 pixels."
  - "`bun run typecheck` and `bun run validate` exit 0."
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @8c2b40e
- ledger: {"activeMs":368426,"agent":"gpt-6.2-sol","at":"2026-12-11T19:36:52.426Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-ef9cf3fb-S1/keep-mobile-editor-navigation-visible","wallMs":368426}
- shipped-in: `e3d1fb65750c`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @8c2b40e
- review-log: approved by gpt-6-luna — verified at 87d9f4e376f3, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 2/2: (1) Browser suite: 23 pass, 0 fail, 745 assertions; responsive editor geometry test passed across EN/ES at 390px and desktop checks at 1280/1440px. (2) bun run typecheck exited 0; bun run validate reported PASS. — Reviewed first-parent diff of delivering merge 87d9f4e376f3c3dc44549454a70d087f238b0be3. It only adds editor-specific responsive tab layout, reduces generic panel-actions specificity to permit editor layout, resets the editor action margin, and asserts physical tab/control bounds. No behavior changes to editor state, operation, tab semantics, or direct output/source behavior; no macro redesign or extra navigation framework. Verified the full design spec (23/23), typecheck, and validate on the delivery checkout.
- review-attribution: gpt-6.2-sol from commit 87d9f4e376f3 names refs/heads/wip/implement/gpt-6.2-sol/x-ef9cf3fb-S1/keep-mobile-editor-navigation-visible (87d9f4e376f3c3dc44549454a70d087f238b0be3), opened by gpt-6-luna

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` verifies all tab bounds stay visible, the operation label has usable space at 390px in both locales, and previous non-overlap contracts remain intact at 1280 and 1440 pixels.
- `bun run typecheck` and `bun run validate` exit 0.
