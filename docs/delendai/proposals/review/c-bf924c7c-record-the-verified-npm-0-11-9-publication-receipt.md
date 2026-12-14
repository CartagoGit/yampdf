---
id: c-bf924c7c
title: "Record the verified npm 0.11.9 publication receipt"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:45:58.845Z
---

# c-bf924c7c — Record the verified npm 0.11.9 publication receipt

## goal

Record the verified public TypeScript binding version and attached registry archive in the single Release Engine ledger.

## why

Protected release v0.27.0 at 52749228fe0a12b0c3b67c461e74ae1e8b159efd dispatched npm workflow 49407143409 attempt 1. The public registry exposes yampdf 0.11.9 under latest and prealpha, the workflow passed, and the matching component release includes the archive and SHA-256 sidecar.

## non-goals

- No registry writes, deployment, or changes to any other publication target.

## slices

- global_gate: none

### S1 — Verify npm provenance and record the exact published binding
- **Status**: pending
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Use the existing immutable npm receipt recorder, validate exact target and artifact, confirm an idempotent replay, and certify delivery through DelendAI.
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.27.0 ts/v0.11.9 49407143409 1` verifies the canonical public receipt and is idempotent."
  - "`bun run validate` and `bun run typecheck` pass."
- shipped-in: `ed091d44c16d`

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.27.0 ts/v0.11.9 49407143409 1` verifies the canonical public receipt and is idempotent.
- `bun run validate` and `bun run typecheck` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":149210,"agent":"gpt-6-luna","at":"2026-12-14T22:46:04.790Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-bf924c7c-all-G2/record-npm-0-11-9","wallMs":1462210}
