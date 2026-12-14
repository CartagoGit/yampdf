---
id: c-99515ccf
title: "Record the verified public npm receipt for YamPdf 0.11.8"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T17:55:04.679Z
---

# c-99515ccf — Record the verified public npm receipt for YamPdf 0.11.8

## goal

Record the public yampdf 0.11.8 registry receipt after exact GitHub Actions OIDC publication and matching release tarball attestation.

## why

YamPdf v0.25.0 is tagged at main 853f4acb45f4e64fc26bfac78891f29ff9e47b71. Promotion #52 dispatched the authorized workflow 49349929081 for exact TypeScript tag ts/v0.11.8. Preserve immutable version evidence and update the CLI and Docs distribution ledger through the existing verified path.

## non-goals

- Publishing to any registry or mutating npm dist-tags from this unit.
- Changing Git tags, project stage or source versions.

## slices

- global_gate: none

### S1 — Verify and record the exact public npm release receipt
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Require a successful exact workflow attempt, public npm provenance and matching attached tarball SHA-256 through record-npm. Preserve earlier version receipts, retain lifecycle-priority projections and treat tag observations separately from immutable published artefacts.
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.25.0 ts/v0.11.8 49349929081 1` verifies the exact receipt and attached tarball and repeats byte-for-byte."
  - "`bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` verifies immutable receipts and registry documentation projections."
  - "`bun run validate` and `bun run typecheck` pass. Certified develop delivery records the previously verified npm release."
- shipped-in: `bb05765fe158`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.25.0 ts/v0.11.8 49349929081 1` verifies the exact receipt and attached tarball and repeats byte-for-byte.
- `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` verifies immutable receipts and registry documentation projections.
- `bun run validate` and `bun run typecheck` pass. Certified develop delivery records the previously verified npm release.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":170642,"agent":"gpt-6-luna","at":"2026-12-14T17:55:09.074Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-99515ccf-all-G2/record-npm-0-11-8","wallMs":170642}
