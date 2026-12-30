---
id: x-5c67b4e5
title: "Verify both code actions on benchmark evidence panels"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:48:13.662Z
shipped-in:
  - "3795385a62391e0fb7e5a2ad544a4526f082b4ae"
---

# x-5c67b4e5 — Verify both code actions on benchmark evidence panels

## goal

Exercise the copy and expand controls after benchmark hydration before checking JSON evidence.

## why

The browser gate checks a single control after shared panels gained a second action. GitHub run 52835777852 stopped before exercising the JSON dialogs.

## non-goals

- Do not change commands or the original evidence downloads.

## slices

- global_gate: none

### S1 — Exercise copy and expanded command with focus restoration
- **Status**: done
- **DependsOn**: [x-6e8cba11, x-36045c50, x-2d27d722]
- **Files**: `apps/docs/tests/json-panel.spec.ts`
- **Gate**: type
- **Decisions**: Click the controls by role and independently check the command and dialog.
- acceptance:
  - "Run `bun test --timeout 60000 apps/docs/tests/json-panel.spec.ts` with Chromium and verify keyboard dismissal and unchanged JSON links."
  - "Run `bun run validate` and `bun run typecheck`."
- shipped-in: `3795385a6239`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 3795385a6239, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Inspected the changed Chromium case: it exercises copy and expand by their distinct selectors, verifies the exact command and highlighted modal text, dismisses… (2) Successful GitHub `pr.yml` run 52845227737 covers exact integrated SHA 5d36e83b8; 3795385 is an ancestor. No additional build or browser run was started. — The browser test assertions cover both code actions, Escape focus restoration, and retained JSON downloads; exact integrated CI is green.

## acceptance

- Run `bun test --timeout 60000 apps/docs/tests/json-panel.spec.ts` with Chromium and verify keyboard dismissal and unchanged JSON links.
- Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":126092,"agent":"gpt-6.3-astra","at":"2026-12-30T20:48:21.557Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-5c67b4e5-all/bench-code","wallMs":126092}
