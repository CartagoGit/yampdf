---
id: x-7f8512b0
title: "Keep narrow SDK install commands readable beside copy and expand controls"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T04:47:41.327Z
shipped-in:
  - "6256a69bc11f7a9c8c575ea7825acc02390bb873"
---

# x-7f8512b0 — Keep narrow SDK install commands readable beside copy and expand controls

## goal

Expose the entire install command and maintain the shared actions in compact SDK panels.

## why

The Python installation command is cut off on a phone because the inline controls leave room for only half a line.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Adapt shell command placement to the code panel width and verify mobile behavior
- **Status**: done
- **DependsOn**: [f-f544ee84]
- **Files**: `libs/app-shell/_code-panel.scss`, `apps/docs/tests/playground.spec.ts`
- **Gate**: type
- **Decisions**: Wrap shell commands visually without changing their clipboard text, preserving exact source formatting in other panels.
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts` with the browser and verify a narrow panel."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `d20b8519c841`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 6256a69bc11f, validate exit 0 and tests 19/19 claimed, no recorded run cited; acceptance 2/2: (1) Narrow-panel browser test passed: shell commands wrap below the toolbar with clipboard text intact. (2) Bun typecheck and validate both exited 0; 26 shared tests passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: playground-peer/logs/common-tests.log plus verified local gates on e10a5da41

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts` with the browser and verify a narrow panel.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":239818,"agent":"gpt-6.3-astra","at":"2026-12-31T04:47:45.805Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-7f8512b0-all/sdk-compact","wallMs":239818}
