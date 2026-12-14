---
id: c-19e8396e
title: "Record the verified npm 0.11.5 publication receipt"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T04:25:57.479Z
---

# c-19e8396e — Record the verified npm 0.11.5 publication receipt

## goal

Record the exact public yampdf 0.11.5 registry evidence in the existing release ledger so both Docs locales show the verified default install.

## why

Protected OIDC workflow 49210195256 succeeded at the exact v0.22.0 main merge. A fresh default npm install selected 0.11.5, matched the certified candidate SRI and verified its registry signature and attestation. The TypeScript GitHub Release has the same archive with its checksum. The current ledger still records npm 0.11.4.

## non-goals

- Publishing, changing dist-tags, deploying Pages or modifying any other registry entry.

## slices

- global_gate: none

### S1 — Record the exact public npm receipt and validate its Docs projection
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Invoke the existing public receipt recorder in the owned unit. Preserve the Git release and all other registry fields. Repeat byte-idempotently and validate both Docs locales.
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.22.0 ts/v0.11.5 49210195256 1` records the exact public npm receipt and a second run is byte-identical."
  - "`bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves both locales read the recorded publication evidence."
  - "`bun run validate` succeeds on the recorded ledger."
- shipped-in: `7bd4ca3bef5a`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.22.0 ts/v0.11.5 49210195256 1` records the exact public npm receipt and a second run is byte-identical.
- `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves both locales read the recorded publication evidence.
- `bun run validate` succeeds on the recorded ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T04:26:02.705Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-19e8396e-all-G2/work"}
