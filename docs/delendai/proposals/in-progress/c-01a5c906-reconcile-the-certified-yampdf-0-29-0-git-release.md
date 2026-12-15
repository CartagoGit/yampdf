---
id: c-01a5c906
title: "Reconcile the certified YamPdf 0.29.0 Git release"
kind: chore
status: in-progress
type: proposal
track: general
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T05:35:53.601Z
---

# c-01a5c906 — Reconcile the certified YamPdf 0.29.0 Git release

## goal

Record the public certified v0.29.0 release in develop without changing registry publication receipts.

## why

The exact release is certified on main at 576fd38866553fbbf3cbfca8ae78238ef88fb3a7 and needs the normal engine reconciliation on develop.

## non-goals

- Publishing npm or any registry package
- Changing component versions or source code

## slices

- global_gate: none

### S1 — Record the certified Git release
- **Status**: pending
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun run release:plan --json` and `bun tools/scripts/release/engine/record.script.ts --json` twice record v0.29.0 from the exact annotated main release while preserving the prior npm 0.11.9 receipt."

## acceptance

- `bun run release:plan --json` and `bun tools/scripts/release/engine/record.script.ts --json` twice record v0.29.0 from the exact annotated main release while preserving the prior npm 0.11.9 receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-15T05:35:59.161Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/c-01a5c906-all/reconcile-yampdf-0-29-0-git-release"}
