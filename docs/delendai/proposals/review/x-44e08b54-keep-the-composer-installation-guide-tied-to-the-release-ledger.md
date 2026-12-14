---
id: x-44e08b54
title: "Keep the Composer installation guide tied to the release ledger"
kind: fix
status: review
type: proposal
track: docs
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T18:15:35.182Z
---

# x-44e08b54 — Keep the Composer installation guide tied to the release ledger

## goal

Help users choose the certified PHP component version from the existing release ledger and install the single monorepo package with Composer, Symfony, or Laravel.

## why

The Composer root compatibility audit recorded an exact point-in-time comparison. The public installation guide calls those sample project and PHP versions current, so the description drifts when either component advances.

## non-goals

- Publishing a Composer repository or touching registry state.
- Changing exact version evidence in the historical proposal or fixtures.

## slices

- global_gate: none

### S1 — Reference release state from the Composer guide
- **Status**: review
- **Files**: `docs/distribution.md`
- **Gate**: lint
- **Decisions**: Link to the current component entry in the release ledger. Keep exact fixture identities in the audit and executable test, where they represent recorded evidence. Keep the existing Composer staging and install commands.
- acceptance:
  - "`bun run validate` passes and the public PHP instructions derive the current component version from the release ledger."
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts tools/scripts/package/composer-feed.spec.ts --bail` preserves fixture/package coverage and the guide still explains the one-repository, one-package route."
- shipped-in: `ced831262831`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun run validate` passes and the public PHP instructions derive the current component version from the release ledger.
- `bun test tools/scripts/package/composer-root-compatibility.spec.ts tools/scripts/package/composer-feed.spec.ts --bail` preserves fixture/package coverage and the guide still explains the one-repository, one-package route.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":156523,"agent":"gpt-6-luna","at":"2026-12-14T18:15:43.499Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-44e08b54-all-G2/composer-guide-release-ledger","wallMs":156523}
