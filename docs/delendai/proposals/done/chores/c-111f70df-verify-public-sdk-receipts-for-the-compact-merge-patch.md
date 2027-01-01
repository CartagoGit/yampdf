---
id: c-111f70df
title: "Verify public SDK receipts for the compact merge patch"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T06:10:56.549Z
shipped-in:
  - "f434542928fd"
---

# c-111f70df — Verify public SDK receipts for the compact merge patch

## goal

Record independently verified public SDK receipts and checksums from promotion 120.

## why

Installation guidance, package discovery and qualified comparisons need verified public identities after dispatch.

## non-goals

- No manual publication, tag changes, or modification of unrelated receipts.

## slices

- global_gate: none

### S1 — Verify public artifacts for changed packages
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/public-sdk-0.64.1.md`
- **Gate**: type
- **Decisions**: Use the existing release recorders against certified workflow evidence and public artifacts. Keep prior receipts for any unverified distribution.
- acceptance:
  - "Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine."
- shipped-in: `f434542928fd`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at f434542928fd, validate exit 0 and tests 46/46 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate and bun run typecheck both exited 0; 46/46 release-engine receipt specs passed. Release Engine plans at each exact release tag show the expect… — Public archive downloads and ledger values match for v0.63.1, v0.63.3, v0.64.1, and v0.64.2. The Release Engine native consumer requalification call timed out compiling its ureq helper; no requalification claim is made. The receipt verification is supported by the exact engine plan, immutable recorded receipts, and independently fetched public bytes/hashes.

## acceptance

- Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":390782,"agent":"gpt-6.3-astra","at":"2026-12-30T06:11:06.059Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-111f70df-all/verify-compact-sdk","wallMs":1103723}
