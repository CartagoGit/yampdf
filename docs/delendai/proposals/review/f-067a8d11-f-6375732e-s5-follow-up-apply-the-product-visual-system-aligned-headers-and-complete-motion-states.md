---
id: f-067a8d11
title: "f-6375732e S5 follow-up: Apply the product visual system, aligned headers and complete motion states"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-13
follows: f-6375732e S5
---

# f-067a8d11 — f-6375732e S5 follow-up: Apply the product visual system, aligned headers and complete motion states

## goal

Meet the criteria mai-code-2-flash found unmet in f-6375732e S5:

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 1440x900 browser and a 390x844 browser and proves Editor/Result headers have equal outer heights and baselines with the Editor action present, while all tab, manager, Summary and viewer controls remain reachable without horizontal or vertical overlap.: Suite ran once but bailed after 16 tests; it timed out at apps/preview/tests/design.spec.ts:1971 waiting for #pages canvas during `fresh workspaces reach the canvas...`; this viewport-header acceptance was not completed.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 1280x640 short desktop viewport and proves the document workbench, equal headers, page selector, controls, modals and scrolling regions remain reachable with no clipped actions or nested page-level scroll traps.: The suite did not complete and bailed at the canvas/startup timeout; no short-desktop acceptance result was obtained.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario brand/light/dark proves canonical palette tokens, en/es key parity, deliberate non-generic hierarchy and no proofing grid/guide lines painted behind the PDF surface.: Static theme tests passed, but the single full suite exited nonzero at the later canvas/startup timeout and did not provide a completed real-browser theme scenario.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario each meaningful state transition proves tab, dropdown/options, panel, page-jump, scale, enabled/disabled, loading, modal, status, media/data-row and template-selection transitions occur and do not resize surrounding geometry.: Not completed because the suite bailed at apps/preview/tests/design.spec.ts:1971.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario `prefers-reduced-motion: reduce` disables or replaces non-essential tab, jump, scale, loading-perimeter and modal motion while state, focus and status remain visible and operable.: Not completed because the suite bailed at apps/preview/tests/design.spec.ts:1971.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario loading at desktop/mobile proves the viewer perimeter is substantially thicker than the idle border, is positioned over the reserved frame without layout shift, and settles to calm idle/success/error states in all three themes.: Not completed because the suite bailed at apps/preview/tests/design.spec.ts:1971.

## why

The review of f-6375732e S5 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-6375732e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Apply the product visual system, aligned headers and complete motion states
- **Status**: pending
- **Files**: `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/design.spec.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `apps/preview/tests/preview-command-timing.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 1440x900 browser and a 390x844 browser and proves Editor/Result headers have equal outer heights and baselines with the Editor action present, while all tab, manager, Summary and viewer controls remain reachable without horizontal or vertical overlap. — proven by apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 1280x640 short desktop viewport and proves the document workbench, equal headers, page selector, controls, modals and scrolling regions remain reachable with no clipped actions or nested page-level scroll traps. — proven by apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario brand/light/dark proves canonical palette tokens, en/es key parity, deliberate non-generic hierarchy and no proofing grid/guide lines painted behind the PDF surface. — proven by apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario each meaningful state transition proves tab, dropdown/options, panel, page-jump, scale, enabled/disabled, loading, modal, status, media/data-row and template-selection transitions occur and do not resize surrounding geometry. — proven by apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario `prefers-reduced-motion: reduce` disables or replaces non-essential tab, jump, scale, loading-perimeter and modal motion while state, focus and status remain visible and operable. — proven by apps/preview/tests/design.spec.ts"
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario loading at desktop/mobile proves the viewer perimeter is substantially thicker than the idle border, is positioned over the reserved frame without layout shift, and settles to calm idle/success/error states in all three themes. — proven by apps/preview/tests/design.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @6b449e2
- criterion-evidence: 2 fail apps/preview/tests/design.spec.ts @6b449e2
- criterion-evidence: 3 fail apps/preview/tests/design.spec.ts @6b449e2
- criterion-evidence: 4 fail apps/preview/tests/design.spec.ts @6b449e2
- criterion-evidence: 5 fail apps/preview/tests/design.spec.ts @6b449e2
- criterion-evidence: 6 fail apps/preview/tests/design.spec.ts @6b449e2
- ledger: {"activeMs":594656,"agent":"gpt-6-luna","at":"2026-12-14T02:35:08.656Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-067a8d11-S1/keep-final-render-perimeter","wallMs":2847656}
- shipped-in: `1224fb64d7cc`

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 1440x900 browser and a 390x844 browser and proves Editor/Result headers have equal outer heights and baselines with the Editor action present, while all tab, manager, Summary and viewer controls remain reachable without horizontal or vertical overlap.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 in a real 1280x640 short desktop viewport and proves the document workbench, equal headers, page selector, controls, modals and scrolling regions remain reachable with no clipped actions or nested page-level scroll traps.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario brand/light/dark proves canonical palette tokens, en/es key parity, deliberate non-generic hierarchy and no proofing grid/guide lines painted behind the PDF surface.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario each meaningful state transition proves tab, dropdown/options, panel, page-jump, scale, enabled/disabled, loading, modal, status, media/data-row and template-selection transitions occur and do not resize surrounding geometry.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario `prefers-reduced-motion: reduce` disables or replaces non-essential tab, jump, scale, loading-perimeter and modal motion while state, focus and status remain visible and operable.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 and Scenario loading at desktop/mobile proves the viewer perimeter is substantially thicker than the idle border, is positioned over the reserved frame without layout shift, and settles to calm idle/success/error states in all three themes.
