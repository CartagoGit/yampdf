---
id: c-c97887d2
title: "Record the verified public npm receipt for YamPdf 0.11.10"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T06:02:34.706Z
---

# c-c97887d2 — Record the verified public npm receipt for YamPdf 0.11.10

## goal

Record the exact public yampdf 0.11.10 registry artifact, attestation and component release attachment in the shared distribution ledger after successful OIDC publication.

## why

Protected promotion #56 released v0.29.0 at 576fd38866553fbbf3cbfca8ae78238ef88fb3a7 and authorized npm run 49472142565 for ts/v0.11.10. The docs, CLI and subsequent benchmarks must read the same independently validated immutable version receipt.

## non-goals

- Publish, move an npm tag manually, deploy Pages, or record any other registry.
- Change history for an earlier public package or accept an absent or mismatched release attachment.

## slices

- global_gate: none

### S1 — Verify and retain the exact 0.11.10 npm receipt and current lifecycle observations
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/release/engine/record-npm.script.ts v0.29.0 ts/v0.11.10 49472142565 1` verifies GitHub Actions provenance, tarball integrity and component Release attachment and repeats byte-for-byte."
  - "`bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` proves the immutable receipt and shared distribution projections without erasing any previous version."
  - "`bun run typecheck` and `bun run validate` pass and the public registry reports the correct highest available lifecycle tag before the receipt is delivered."
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-npm.spec.ts @3e08384
- ledger: {"activeMs":227823,"agent":"gpt-6-luna","at":"2026-12-15T06:14:06.823Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-c97887d2-S1/record-npm-0-11-10","wallMs":227823}
- shipped-in: `9c27e8398fcd`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 2 pass tools/scripts/release/engine/tests/record-npm.spec.ts @3e08384

## acceptance

- `bun tools/scripts/release/engine/record-npm.script.ts v0.29.0 ts/v0.11.10 49472142565 1` verifies GitHub Actions provenance, tarball integrity and component Release attachment and repeats byte-for-byte.
- `bun test tools/scripts/release/engine/tests/record-npm.spec.ts apps/docs/tests/distribution.spec.ts --bail` proves the immutable receipt and shared distribution projections without erasing any previous version.
- `bun run typecheck` and `bun run validate` pass and the public registry reports the correct highest available lifecycle tag before the receipt is delivered.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T06:02:44.677Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-c97887d2-all-G2/record-npm-0-11-10"}
