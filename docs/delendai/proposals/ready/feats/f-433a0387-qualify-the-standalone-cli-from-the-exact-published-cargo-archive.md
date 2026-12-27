---
id: f-433a0387
title: "Qualify the standalone CLI from the exact published Cargo archive"
kind: feat
status: ready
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
- **Status**: pending
- **Files**: `tools/scripts/package/crates-public-consumer-proof.script.ts`, `tools/scripts/package/crates-public-consumer-proof.spec.ts`
- **Gate**: none
- **Decisions**: Derive the CLI requirement from the exact tagged Cargo manifest. Preserve historical library-only proofs. Install the exact registry package with Cargo after archive checksum qualification, verify the CLI version, render resolved HTML and inspect it, and verify the resulting PDF with qpdf and Poppler with the network disabled. Reuse the qualified public browser cache and keep install timing distinct from execution.
- acceptance:
  - "Run `bun test tools/scripts/package/crates-public-consumer-proof.spec.ts` with historical and standalone manifests and malformed/mismatched native CLI results."
  - "Run `bun run validate` and preserve later real public execution as pending until the exact CLI-enabled crate is available."

## acceptance

- Run `bun test tools/scripts/package/crates-public-consumer-proof.spec.ts` with historical and standalone manifests and malformed/mismatched native CLI results.
- Run `bun run validate` and preserve later real public execution as pending until the exact CLI-enabled crate is available.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:13:15.110Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-433a0387-all/work"}
