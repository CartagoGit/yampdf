---
id: f-e99c9b81
title: "Execute additional SDK playground examples and verify the actual files for each selection"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:35:54.941Z
shipped-in:
  - "b1b87029846370b6065937bd13067b9815be8320"
---

# f-e99c9b81 — Execute additional SDK playground examples and verify the actual files for each selection

## goal

Publish source-bound outputs for JavaScript alongside TypeScript, Python and PHP and cover more than merge and inspect with the offline worker.

## why

The site has many examples that show no saved result even though the same offline worker can execute their exact source.

## non-goals

- Never use an output from a different SDK or run downloaded user code.

## slices

- global_gate: none

### S1 — Extend verified offline outputs for SDK source examples
- **Status**: done
- **Files**: `apps/docs/src/data/playground-output.service.ts`, `tools/scripts/docs/playground-output.script.ts`, `tools/scripts/docs/playground-output.spec.ts`, `apps/docs/src/server/build.script.ts`, `.github/actions/build-docs/action.yml`, `tools/scripts/ci/workflows.script.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/tests/playground.spec.ts`, `apps/docs/src/components/playground-page.component.tsx`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/site-shell.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the checksum-verified corpus and existing native worker. Verify the SDK source, component version, produced bytes and thumbnail of each record.
- acceptance:
  - "Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `f25f79f4cc3e`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b1b870298463, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Output verification passed across seven SDK languages, with 116 real files and split part-2 coverage. (2) Bun typecheck and validate both exited 0; 26 shared tests passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: playground-peer/logs/common-tests.log plus verified local gates on e10a5da41

## acceptance

- Run `bun test tools/scripts/docs/playground-output.spec.ts` and produce real SDK output in the offline toolbox.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1142829,"agent":"gpt-6.3-astra","at":"2026-12-31T03:36:02.211Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-e99c9b81-all/sdk-artifacts","wallMs":1142829}
