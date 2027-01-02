---
id: c-000ff59a
title: "Verify public SDK receipts for the native and studio release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:57:23.223Z
shipped-in:
  - "7e1d45e29aa0c5842b4c30797193bc6b8d65fb39"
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
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/public-sdk-0.63.0.md`
- **Gate**: type
- **Decisions**: Use the existing release recorders against certified workflow evidence and public artifacts. Keep prior receipts for any unverified distribution.
- acceptance:
  - "Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine."
- shipped-in: `7e1d45e29aa0`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 7e1d45e29aa0, validate exit 0 and tests 45/45 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate and bun run typecheck both exit 0; release engine receipt-spec.log reports 45 pass and 0 fail; the recorded npm receipt matches the public arc… — Verified exact npm public source and consumer receipt: run 52649265085, commit 0aac8f0defc189c66735bdefcd457592c083cad3, tarball SHA-256 7a0ca7e92731ff7e1e528c9490d76ae33386c02d8b5d396cf51b0cd168d8c4a2, matching public-downloads.json. Public native workflow 52649329421 succeeded; native-live.log includes a host-specific GLIBC_2.39 loader warning while its C99 and C++11 consumers completed successfully; scope platform claims to the qualified Linux x64 glibc artifact.

## acceptance

- Run `bun run validate` and `bun run typecheck`. Verify each changed receipt against its actual public source using the release engine.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":619038,"agent":"gpt-6.3-astra","at":"2026-12-30T00:57:30.037Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-000ff59a-all/record-certified-sdk-receipts","wallMs":1252038}
