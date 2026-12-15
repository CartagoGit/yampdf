---
id: x-d20f98b3
title: "Report the actual Rust compiler requirement for source consumers"
kind: fix
status: review
type: proposal
track: distribution
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T22:37:27.779Z
---

# x-d20f98b3 — Report the actual Rust compiler requirement for source consumers

## goal

Make the minimum Rust version visible and verifiable for a clean Cargo consumer and in the distribution dashboard.

## why

The generated dashboard repeats edition 2021 as the minimum Rust compiler. In the network-isolated candidate rehearsal, Cargo metadata for the default locked Linux x64 build shows that zip 9.9.0 and aes 0.9.4 declare Rust 1.89. The extracted 0.13.0-alpha.1 crate built and ran with Rust 1.99.0. The edition alone gives downstream Cargo users the wrong compatibility expectation.

## non-goals

- Publish to crates.io or add a new registry workflow.
- Downgrade runtime dependencies or promise untested toolchains or platforms.

## slices

- global_gate: none

### S1 — Separate the Rust edition, dependency floor and certified compiler
- **Status**: review
- **Files**: `docs/planning/support-matrix.json`, `docs/distribution.md`
- **Gate**: none
- **Decisions**: Use the existing support matrix projection and the crate rehearsal. Report the dependency floor as a bound and name the tested compiler until the full crate consumer has passed at the minimum. Keep the existing toolbox and separate compiler edition from source consumer compatibility.
- acceptance:
  - "Run `cargo metadata --offline --locked --format-version 1 --filter-platform=x86_64-unknown-linux-gnu --manifest-path product/yampdf/core/Cargo.toml` to verify the default locked Linux x64 dependency floor and identify its determining crate."
  - "Run `bun tools/scripts/package/registry-candidate.script.ts --prepare-crate` in the project toolbox with networking disabled. Record which compiler built and ran the extracted package."
  - "Run `bun test apps/docs/tests/distribution.spec.ts` and `bun run validate`. Confirm that dashboard evidence matches the support matrix and distinguishes a locked dependency requirement from a compiler tested with an extracted crate."
- criterion-evidence: 3 pass apps/docs/tests/distribution.spec.ts @3557c2e
- ledger: {"activeMs":76129,"agent":"gpt-6.2-sol","at":"2026-12-15T22:40:39.129Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-d20f98b3-S1/report-the-actual-rust-compiler-requirement-for","wallMs":76129}
- shipped-in: `f28c331c7eea`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 3 pass apps/docs/tests/distribution.spec.ts @3557c2e

## acceptance

- Run `cargo metadata --offline --locked --format-version 1 --filter-platform=x86_64-unknown-linux-gnu --manifest-path product/yampdf/core/Cargo.toml` to verify the default locked Linux x64 dependency floor and identify its determining crate.
- Run `bun tools/scripts/package/registry-candidate.script.ts --prepare-crate` in the project toolbox with networking disabled. Record which compiler built and ran the extracted package.
- Run `bun test apps/docs/tests/distribution.spec.ts` and `bun run validate`. Confirm that dashboard evidence matches the support matrix and distinguishes a locked dependency requirement from a compiler tested with an extracted crate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-15T22:37:34.908Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-d20f98b3-all/work"}
