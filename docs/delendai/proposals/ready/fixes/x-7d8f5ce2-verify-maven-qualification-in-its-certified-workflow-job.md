---
id: x-7d8f5ce2
title: "Verify Maven qualification in its certified workflow job"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:32:12.705Z
---

# x-7d8f5ce2 — Verify Maven qualification in its certified workflow job

## goal

Record successful Maven publisher runs with the correct private qualification evidence for each certified workflow revision.

## why

Run 52552553428 places the private render and admission steps inside candidate / stage-candidate. The recorder requires a standalone qualify job as seen on run 52264021114, so it rejects the current layout.

## non-goals

- No publication, workflow, archive, credential or release ledger changes.

## slices

- global_gate: none

### S1 — Match Maven qualification to the certified publisher job layout
- **Status**: pending
- **Files**: `tools/scripts/release/engine/record-maven.script.ts`, `tools/scripts/release/engine/tests/record-maven.spec.ts`
- **Gate**: type
- **Decisions**: Read the publisher at the exact workflow revision to distinguish standalone and integrated qualification. Reject missing or ambiguous successful jobs and proof steps. Preserve signed archive, run identity and consumer proof checks.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-maven.spec.ts` to cover successful historical and integrated jobs, and reject incomplete or contradictory job evidence."
  - "Run `bun run validate` and `git diff --check` in the isolated worktree."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-maven.spec.ts` to cover successful historical and integrated jobs, and reject incomplete or contradictory job evidence.
- Run `bun run validate` and `git diff --check` in the isolated worktree.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T15:32:24.303Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-7d8f5ce2-all/maven-merged-qualification"}
