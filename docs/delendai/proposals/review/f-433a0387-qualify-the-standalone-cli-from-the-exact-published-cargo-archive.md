---
id: f-433a0387
title: "Qualify the standalone CLI from the exact published Cargo archive"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T19:13:09.069Z
---

# f-433a0387 — Qualify the standalone CLI from the exact published Cargo archive

## goal

Add ordinary public installation and real native CLI smoke evidence to the shared crates.io consumer proof when the certified artifact declares the standalone binary.

## why

The standalone CLI now passes a real locally installed archive proof, while the public Cargo proof exercises only the library. Reusing the public proof entry point allows the first certified crate carrying the binary to qualify it in the same isolated consumer.

## non-goals

- No registry writes, candidate version changes or historical receipt upgrades.
- No alternate package registry or duplicate PDF renderer.

## slices

- global_gate: none

### S1 — Exercise the exact installed native CLI in the existing toolbox
- **Status**: review
- **Files**: `tools/scripts/package/crates-public-consumer-proof.script.ts`, `tools/scripts/package/crates-public-consumer-proof.spec.ts`, `tools/scripts/release/engine/record-crates.script.ts`, `tools/scripts/release/engine/tests/record-crates.spec.ts`, `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`
- **Gate**: none
- **Decisions**: Derive the standalone requirement from the exact tagged Cargo manifest. Preserve historical library-only receipts. Run ordinary Cargo installation and verify the checksum, standalone version, real render and inspection offline in the existing toolbox. Require the exact CLI evidence at release recording and matrix admission for each certified crate declaring the standalone target.
- acceptance:
  - "Run `bun test tools/scripts/package/crates-public-consumer-proof.spec.ts` with historical and standalone manifests and malformed/mismatched native CLI results."
  - "Run `bun run validate` and preserve later real public execution as pending until the exact CLI-enabled crate is available."
- shipped-in: `0967c71ad0c2`
- ledger: {"activeMs":211171,"agent":"gpt-6.2-sol","at":"2026-12-27T19:19:17.171Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-433a0387-S1/prove-public-cargo-cli","wallMs":211171}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/crates-public-consumer-proof.spec.ts @73e867b

## acceptance

- Run `bun test tools/scripts/package/crates-public-consumer-proof.spec.ts` with historical and standalone manifests and malformed/mismatched native CLI results.
- Run `bun run validate` and preserve later real public execution as pending until the exact CLI-enabled crate is available.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:13:15.110Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-433a0387-all/work"}
