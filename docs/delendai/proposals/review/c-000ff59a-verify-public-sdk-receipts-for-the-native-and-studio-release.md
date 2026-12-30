---
id: c-000ff59a
title: "Verify public SDK receipts for the native and studio release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:57:23.223Z
---

# c-000ff59a — Verify public SDK receipts for the native and studio release

## goal

Link public archive hashes and workflow evidence in the release log. Record only independently verified package and native SDK receipts from promotion 115.

## why

Installation guidance, package discovery and qualified comparisons need verified public identities after dispatch.

## non-goals

- No manual publication, tag changes, or modification of unrelated receipts.

## slices

- global_gate: none

### S1 — Verify public artifacts for changed packages
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/public-sdk-0.63.0.md`
- **Gate**: type
- **Decisions**: Use the existing release recorders against certified workflow evidence and public artifacts. Keep prior receipts for any unverified distribution.
- acceptance:
  - "Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine."
- shipped-in: `7e1d45e29aa0`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":619038,"agent":"gpt-6.3-astra","at":"2026-12-30T00:57:30.037Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-000ff59a-all/record-certified-sdk-receipts","wallMs":1252038}
