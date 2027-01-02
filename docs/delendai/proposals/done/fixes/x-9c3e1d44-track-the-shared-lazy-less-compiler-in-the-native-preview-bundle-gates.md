---
id: x-9c3e1d44
title: "Track the shared lazy Less compiler in the native Preview bundle gates"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T20:53:32.321Z
shipped-in:
  - "5d36e83b8"
---

# x-9c3e1d44 — Track the shared lazy Less compiler in the native Preview bundle gates

## goal

Verify that the actual split compiler chunk is served and requested exactly on first Less use.

## why

CI run 52835777852 expects the old package basename after the shared browser compiler replaced the lazy Less package entry.

## non-goals

- Do not load Less eagerly or weaken checks for lazy loading.

## slices

- global_gate: none

### S1 — Share the exact compiler filename contract across static and runtime checks
- **Status**: done
- **DependsOn**: [x-9c311ab3, x-1abf932e]
- **Files**: `apps/preview/tests/design.spec.ts`, `apps/preview/tests/preview.spec.ts`, `new:apps/preview/tests/preview-chunks.helper.ts`
- **Gate**: type
- **Decisions**: Assert the full split module set and the first Less request using a shared path pattern.
- acceptance:
  - "Run `bun test apps/preview/tests/preview.spec.ts apps/preview/tests/design.spec.ts -t "fresh workspaces reach the canvas|serves bundled modules from canonical"` with the native worker and Chromium."
  - "Run `bun run validate` and `bun run typecheck`."
- shipped-in: `7c8e24c47ae7`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5d36e83b8, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 2/2: (1) Exact integrated SHA is covered by successful GitHub pr.yml run 52845227737; less-fullsite.log is 19/19, and native-fit-regression.log records fresh startup. (2) Successful GitHub pr.yml run 52845227737 on exact integrated SHA 5d36e83b8. — Independent review approved: the shared chunk matcher names the lazy compiler output emitted from less-compiler.ui.ts and retains formatter chunk checks. Static/browser evidence is green on the exact integrated candidate.

## acceptance

- Run `bun test apps/preview/tests/preview.spec.ts apps/preview/tests/design.spec.ts -t "fresh workspaces reach the canvas|serves bundled modules from canonical"` with the native worker and Chromium.
- Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":111470,"agent":"gpt-6.3-astra","at":"2026-12-30T20:53:39.054Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-9c3e1d44-all/less-chunk","wallMs":111470}
