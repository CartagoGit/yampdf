---
id: c-9232aa72
title: "Refresh yanked Serde packages in the Rust release lockfile"
kind: chore
status: done
type: proposal
track: core
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T16:01:54.959Z
shipped-in:
  - "e7a6bc9974b312dae3e486794e1dfd4634d165d7"
---

# c-9232aa72 — Refresh yanked Serde packages in the Rust release lockfile

## goal

Package the Rust core from a lockfile whose Serde dependency family is available for fresh consumer resolution.

## why

A real cargo package rehearsal warns that serde, serde_core and serde_derive 1.0.229 are yanked. The crates.io sparse registry index confirms all three withdrawals and lists 1.0.230 as non-yanked. This is separate from the existing patched serde_json 1.0.157 dependency and does not change the PDF contract.

## non-goals

- Do not change the public crate or worker interface, Rust packaging version policy, or release/publish any artifact.
- Do not refresh unrelated dependencies unless their resolution is technically required and demonstrated by Cargo.

## slices

- global_gate: none

### S1 — Pin the next compatible Serde family resolution in Cargo.lock
- **Status**: done
- **Files**: `product/yampdf/core/Cargo.lock`
- **Gate**: e2e
- **Decisions**: Use Cargo's normal checksum-verified targeted update for serde 1.0.230 and its two synchronized dependencies. Preserve serde_json, the worker contract and all other independent resolved versions. Inspect the package warnings and compile with the project toolbox. Verify the supported Rust toolchain covers the published dependency's minimum.
- acceptance:
  - "`cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde` shows the exact non-yanked family and the Cargo.lock diff is limited to the required dependency closure."
  - "`cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec` and `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` preserve the existing core contract."
  - "`cargo package --locked --offline --no-verify` in an isolated candidate archive rehearsal reports none of the previously observed Serde yank warnings."
- shipped-in: `dd136c872490`
- ledger: {"activeMs":353000,"agent":"gpt-6.2-sol","at":"2026-12-12T16:33:41.965Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"},{"model":"gpt-6-luna","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-9232aa72-S1/refresh-yanked-serde-packages-in-the-rust","wallMs":3237000}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at e7a6bc9974b3, validate exit 0 and tests 15/15 claimed, no recorded run cited; acceptance 3/3: (1) cargo tree showed serde v1.0.230 under yampdf v0.10.0; diff is limited to serde/serde_core/serde_derive lock entries. (2) worker_contract_spec passed 15/15 executed tests (1 opt-in ignored); cargo check --locked --all-targets finished successfully. (3) cargo package in product/yampdf/core packed 112 files and reported only missing docs/homepage/repository metadata, with no Serde yank warning. — Verified Cargo.lock serde family 1.0.230, worker contract 15/15, all-target check, and offline package with no Serde yank warning.

## acceptance

- `cargo tree --locked --manifest-path product/yampdf/core/Cargo.toml -i serde` shows the exact non-yanked family and the Cargo.lock diff is limited to the required dependency closure.
- `cargo test --release --locked --manifest-path product/yampdf/core/Cargo.toml --test worker_contract_spec` and `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` preserve the existing core contract.
- `cargo package --locked --offline --no-verify` in an isolated candidate archive rehearsal reports none of the previously observed Serde yank warnings.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T16:02:19.912Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-9232aa72-all/work"}
