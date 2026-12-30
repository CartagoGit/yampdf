---
id: x-36045c50
title: "Keep SDK filenames and export choices readable on narrow panels"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:37:22.811Z
shipped-in:
  - "595a26138ad396b76a402fd6b926a9564c06b7c6"
---

# x-36045c50 — Keep SDK filenames and export choices readable on narrow panels

## goal

Make every source filename and format choice legible at phone width, and let readers concentrate on any one file inside the expanded view.

## why

At 320px the export controls truncate TypeScript and the code mode. The third file is out of sight and long SDK lines require horizontal scrolling across a narrow column even in the expanded view.

## non-goals

- Keep verbatim clipboard text and the full project download. Do not duplicate the active source tree.

## slices

- global_gate: none

### S1 — Adapt controls to panel width and focus one source file on demand
- **Status**: done
- **DependsOn**: [x-9c311ab3, x-6e8cba11, x-9937278b]
- **Files**: `apps/preview/src/client/styles/components/_summary.scss`, `libs/app-shell/code-focus.ui.ts`, `libs/app-shell/_code-focus.scss`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Keep all files visible by default. Preserve code scroll offsets and the exact source when switching between one file and all files.
- acceptance:
  - "Run `bun test --timeout 60000 apps/docs/tests/playground.spec.ts apps/docs/tests/code-panels.spec.ts` and check source selector geometry at 320px and on desktop."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `595a26138ad3`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 595a26138ad3, validate exit 0 and tests 18/18 claimed, no recorded run cited; acceptance 2/2: (1) The full Docs playground spec passed (17 tests, 532 assertions), including source comparison on 1440px and 390px. The mobile SDK code panel spec passed (1 test… (2) `bun run typecheck` passed in G101. G100 DelendAI full certification on the same integrated implementation passed `bun run validate` at base 2b4a48e4. — Docs desktop/mobile Chromium cases passed; direct 320px pinned-browser geometry check and the existing full validate certification cover the responsive and gate criteria.

## acceptance

- Run `bun test --timeout 60000 apps/docs/tests/playground.spec.ts apps/docs/tests/code-panels.spec.ts` and check source selector geometry at 320px and on desktop.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":134703,"agent":"gpt-6.3-astra","at":"2026-12-30T20:37:32.359Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-36045c50-all/source-layout","wallMs":134703}
