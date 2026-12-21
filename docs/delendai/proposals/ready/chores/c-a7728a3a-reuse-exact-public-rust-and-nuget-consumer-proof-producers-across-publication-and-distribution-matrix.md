---
id: c-a7728a3a
title: "Reuse exact public Rust and NuGet consumer proof producers across publication and distribution matrix"
kind: chore
status: ready
type: proposal
track: quality
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T00:00:27.194Z
---

# c-a7728a3a — Reuse exact public Rust and NuGet consumer proof producers across publication and distribution matrix

## goal

Use one ordinary consumer implementation for each public registry across hosted publication and subsequent independent distribution proofs, preserving historical evidence and actual disconnected rendering.

## why

Rust publication runs a large inline proof body that cannot be reused by the distribution matrix. NuGet qualification and public workflow repeat historical checkout and proof invocation logic. The public matrix needs the same certified identity, actual install/operations and offline verification without duplicating installer logic.

## non-goals

- No new registry publication, artifact replacement, manual credential handling, heavyweight local rebuild or change to published receipt identities.

## slices

- global_gate: none

### S1 — Extract common exact consumer producers and reuse them from hosted workflows
- **Status**: pending
- **DependsOn**: [f-671e2fe8, f-ac54caa2]
- **Files**: `new:tools/scripts/package/crates-consumer-proof.service.ts`, `new:tools/scripts/package/crates-consumer-proof.script.ts`, `new:tools/scripts/package/crates-consumer-proof.spec.ts`, `new:tools/scripts/package/nuget-consumer-proof.service.ts`, `new:tools/scripts/package/nuget-consumer-proof.script.ts`, `new:tools/scripts/package/nuget-consumer-proof.spec.ts`, `tools/scripts/package/php-default-render-proof.script.ts`, `tools/scripts/release/engine/record-crates.script.ts`, `.github/workflows/publish-crates.yml`, `.github/workflows/publish-nuget.yml`, `tools/scripts/package/registry-publication-rehearsal.script.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`
- **Gate**: type
- **Decisions**: Extract read-only Cargo consumer measurement from workflow into a service callable by the matrix on exact historical source/registry archive SHA. Preserve historical proof fields, isolate hosted run details in CLI, share common validation with recorder; verify index/archive SHA, Cargo.lock registry source/checksum before actual cold then physically network-none warm render/inspect/merge/save, engine pin and activation, timing, hashes and cleanup. Reuse existing toolbox helper with optional bounded execution timeout and image ID. Extract one historical clone-based NuGet wrapper calling the exact tagged proof producer, validating admitted package identity and signed public content before/after install, maintaining same-attempt proof envelope. Existing matrix proposal may consume exported adapters separately without duplicating package installation. Test with injected dependencies; defer heavy live proof to coordinated matrix/hosted execution.
- acceptance:
  - "Run `bun test tools/scripts/package/crates-consumer-proof.spec.ts tools/scripts/package/nuget-consumer-proof.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/release/engine/tests/record-crates.spec.ts` with successful exact synthetic measurement and negative candidate/lock/engine/warm-offline/cleanup/authority mutations."
  - "Run `bun run typecheck`, `bun run validate`, `git diff --check`; retain historical receipt compatibility and exact read-only hosted workflow authority. Full clean-container consumer proof is required before claiming new empirical compatibility."

## acceptance

- Run `bun test tools/scripts/package/crates-consumer-proof.spec.ts tools/scripts/package/nuget-consumer-proof.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/release/engine/tests/record-crates.spec.ts` with successful exact synthetic measurement and negative candidate/lock/engine/warm-offline/cleanup/authority mutations.
- Run `bun run typecheck`, `bun run validate`, `git diff --check`; retain historical receipt compatibility and exact read-only hosted workflow authority. Full clean-container consumer proof is required before claiming new empirical compatibility.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-21T00:00:34.260Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-a7728a3a-all/reuse-public-rust-and-nuget-consumers"}
