---
id: x-381bba4e
title: "fix Preview empty-view placeholder contrast on the brand viewer"
kind: fix
status: done
type: proposal
track: all
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T18:38:51.519Z
shipped-in:
  - "c640b1f3e752"
---

# x-381bba4e — fix Preview empty-view placeholder contrast on the brand viewer

## goal

Use the shared proof ink token for the empty PDF viewer placeholder so the Brand theme meets WCAG AA against its light viewer surface.

## why

The current Brand empty-view text uses --muted (#B2C0D8) on --viewer-bg (#D8DEDE), which computes to a 1.35:1 contrast ratio and fails 4.5:1. Light and dark themes remain passing.

## non-goals

- No theme redesign or copy changes
- No changes to unrelated muted text
- No new dependencies

## slices

- global_gate: none

### S1 — S1
- **Status**: done
- **Files**: `apps/preview/src/client/styles/components/_viewer.scss`, `apps/preview/tests/browser.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'empty.*contrast'` passes a real browser regression asserting `.frame-empty` uses var(--proof-ink) and at least 4.5:1 contrast for Brand, light and dark themes."
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @73d54f0
- ledger: {"activeMs":925348,"agent":"gpt-5.6-luna","at":"2026-12-14T19:27:38.348Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-5.6-luna/x-381bba4e-all/preview-empty-view-contrast","wallMs":2922348}
- shipped-in: `c640b1f3e752`
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @73d54f0
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @73d54f0
- criterion-evidence: 1 pass apps/preview/tests/browser.spec.ts @73d54f0
- review-log: approved by mai-code-2-flash — verified at c640b1f3e752, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the g76 review worktree at the tree containing delivery c640b1f3e752 (ancestor of HEAD) with the release worker built and the engine… — Delivery c640b1f3e752 verified: one-line SCSS fix (frame-empty placeholder ink) plus the 41-line real-browser regression covering the three themes with the 4.5:1 WCAG threshold. Both gates first-attempt green. No defects.

## acceptance

- `bun test apps/preview/tests/browser.spec.ts --test-name-pattern 'empty.*contrast'` passes a real browser regression asserting `.frame-empty` uses var(--proof-ink) and at least 4.5:1 contrast for Brand, light and dark themes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T18:38:55.961Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-381bba4e-all/preview-empty-view-contrast"}
