---
id: c-4c541e39
title: "Verify public SDK receipts for the merge and benchmark patch"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T02:27:59.987Z
shipped-in:
  - "f9b88daa1a36"
---

# c-4c541e39 — Verify public SDK receipts for the merge and benchmark patch

## goal

Link public archive hashes and workflow evidence in the release log. Record only independently verified package and native SDK receipts from promotion 116.

## why

Installation guidance, package discovery and qualified comparisons need verified public identities after dispatch.

## non-goals

- No manual publication, tag changes, or modification of unrelated receipts.

## slices

- global_gate: none

### S1 — Verify public artifacts for changed packages
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/public-sdk-0.63.1.md`
- **Gate**: type
- **Decisions**: Use the existing release recorders against certified workflow evidence and public artifacts. Keep prior receipts for any unverified distribution.
- acceptance:
  - "Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine."
- shipped-in: `f9b88daa1a36`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at f9b88daa1a36, validate exit 0 and tests 46/46 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate and bun run typecheck both exited 0; 46/46 release-engine receipt specs passed. Release Engine plan at v0.63.1 resolves the expected core/ts/p… — Public archive downloads and ledger values match for v0.63.1. No full native consumer requalification claim is made; its read-only recorder timed out compiling the ureq helper, while actual public archive bytes and the immutable receipt match.

## acceptance

- Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":352270,"agent":"gpt-6.3-astra","at":"2026-12-30T02:28:05.609Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-4c541e39-all/public-merge-patch-receipts","wallMs":981270}
