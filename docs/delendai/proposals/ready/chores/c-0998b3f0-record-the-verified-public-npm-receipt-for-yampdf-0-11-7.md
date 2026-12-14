---
id: c-0998b3f0
title: "Record the verified public npm receipt for YamPdf 0.11.7"
kind: chore
status: ready
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T16:20:18.571Z
---

# c-0998b3f0 — Record the verified public npm receipt for YamPdf 0.11.7

## goal

Record the public yampdf 0.11.7 registry receipt after exact GitHub Actions OIDC publication and matching release tarball attestation.

## why

YamPdf v0.24.0 is tagged at main 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7. Promotion #51 dispatched the authorized workflow 49330343267 for exact TypeScript tag ts/v0.11.7. Preserve immutable version evidence and update the CLI and Docs distribution ledger through the existing verified path.

## non-goals

- Publishing to any registry or mutating npm dist-tags from this unit.
- Changing Git tags, project stage or source versions.

## slices

- global_gate: none

### S1 — Verify and record the exact public npm release receipt
- **Status**: pending
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Require a successful exact workflow attempt, public npm provenance and matching attached tarball SHA-256 through record-npm. Preserve earlier version receipts, retain lifecycle-priority projections and treat tag observations separately from immutable published artefacts.
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.24.0 ts/v0.11.7 49330343267 1` verifies the exact receipt and attached tarball and repeats byte-for-byte."
  - "`bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` verifies immutable receipts and registry documentation projections."
  - "`bun run validate` and `bun run typecheck` pass. Certified develop delivery records the previously verified npm release."

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.24.0 ts/v0.11.7 49330343267 1` verifies the exact receipt and attached tarball and repeats byte-for-byte.
- `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` verifies immutable receipts and registry documentation projections.
- `bun run validate` and `bun run typecheck` pass. Certified develop delivery records the previously verified npm release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T16:20:23.605Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-0998b3f0-all-G2/record-npm-0-11-7"}
