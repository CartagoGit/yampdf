---
id: x-1b637a3f
title: "Align the workspace Bun declarations with the tested runtime"
kind: fix
status: done
type: proposal
track: release
date: 2027-01-01
delendai-version: 0.6.3
createdAt: 2027-01-01T23:26:25.663Z
shipped-in:
  - "f2e8e28253ac47c91cff27b55116eb4d9b6e3d7a"
---

# x-1b637a3f — Align the workspace Bun declarations with the tested runtime

## goal

Use the Bun 1.5.0 declarations in the workspace and Docs through a shared dependency catalog.

## why

The runtime update would otherwise keep two copies of the old type pin, and Docs also duplicates the existing TypeScript catalog version.

## non-goals

- No change to the public SDK dependency floor or runtime requirements.

## slices

- global_gate: none

### S1 — Share Bun and TypeScript declarations in the workspace
- **Status**: done
- **Files**: `package.json`, `apps/docs/package.json`, `bun.lock`, `tools/scripts/ci/rust-all-targets.script.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Centralize the development declarations. A process terminated without an exit code must fail the Rust and workflow checks.
- acceptance:
  - "Run `bun install --frozen-lockfile`, `bun run typecheck` and `bun run validate`."
  - "Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` and confirm both consumers resolve the same Bun types."
- shipped-in: `c871cd6314c2`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at f2e8e28253ac, validate exit 0 and tests 198/198 claimed, no recorded run cited; acceptance 2/2: (1) bun-types test suite passed 198/198 and retained ci/signal evidence; workspace and Docs resolved @types/bun 1.5.0, bun install 76 installs succeeded, typecheck… (2) bun-types-ci.log 198/198; bun-types-signal.log recorded exit 0, bun-types-install.log checked 76 installs with no changes, and types plus gate passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: bun-types-ci.log, bun-types-install.log, bun-types-signal.log, types and gate

## acceptance

- Run `bun install --frozen-lockfile`, `bun run typecheck` and `bun run validate`.
- Run `bun test tools/scripts/toolbox/toolbox-build.spec.ts` and confirm both consumers resolve the same Bun types.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":460000,"agent":"gpt-6.3-astra","at":"2027-01-01T23:26:30.235Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1b637a3f-all/bun-types","wallMs":460000}
