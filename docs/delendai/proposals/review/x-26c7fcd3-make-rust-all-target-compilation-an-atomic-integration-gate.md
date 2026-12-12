---
id: x-26c7fcd3
title: "Make Rust all-target compilation an atomic integration gate"
kind: fix
status: review
type: proposal
track: ci
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T20:53:18.506Z
---

# x-26c7fcd3 — Make Rust all-target compilation an atomic integration gate

## goal

Every neutral contract field change updates every direct Rust initializer in the same slice.
CI compiles all Rust targets before running expensive core and preview jobs.

## why

A production-breaking RenderJob initializer error currently reaches all-target compilation as E0063.
Running only selected integration tests does not protect dormant test targets from contract drift.

## non-goals

- Changing the render contract or image optimization semantics.
- Replacing the existing nightly/e2e core suites.

## slices

- global_gate: type

### S1 — Repair all direct RenderJob test initializers
- **Status**: done
- **Files**: `core/tests/render_stage_spec.rs`, `core/tests/render_stage_structural_spec.rs`
- **Gate**: type
- **Decisions**: Use the neutral contract default at direct struct construction sites so future policy defaults remain owned by the contract.
- acceptance:
  - "`cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0."
  - "`cargo test --release --test render_stage_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 and proves head staging remains structural."
  - "`cargo test --release --test render_stage_structural_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 after the initializer adopts the contract-owned default."
- ledger: {"activeMs":36187,"agent":"mai-code-2","at":"2026-12-10T21:01:08.187Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-26c7fcd3-S1/rust-all-target-initializers","wallMs":36187}
- shipped-in: `4527a43ba2e2`

### S2 — Make all-target compilation an enforced PR and local gate
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/ci/workflows.script.ts`, `tools/scripts/validate/validate.script.ts`, `delendai.config.json`, `docs/delendai/PROJECT-POLICY.md`, `new:tools/scripts/ci/rust-all-targets.script.ts`, `new:tools/scripts/ci/rust-all-targets.spec.ts`
- **Gate**: e2e
- **Decisions**: Keep the existing core CI prerequisite. Add a Delendai matrix step that runs Cargo in the exact landing candidate. When a certified-worktree merge and its first parent are available, classify their complete changed-path delta without rename folding; run all targets for Rust, toolchain and gate inputs. Missing or ambiguous context runs all targets conservatively. Reuse an ignored, dedicated Cargo check target directory from the shared Git checkout.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and proves core CI runs `cargo check --locked --all-targets --manifest-path core/Cargo.toml` before core tests."
  - "`bun tools/scripts/ci/rust-all-targets.script.ts` exits 0 after compiling every Rust target in the current tree and propagates a failing Cargo verdict."
  - "`bun test tools/scripts/ci/rust-all-targets.spec.ts --bail` proves Rust, toolchain, fixture and gate changes select Cargo, docs-only changes skip Cargo in a Delendai merge candidate, and missing evidence requires Cargo."
  - "`delendai validate` exits 0 and records the real Rust compile gate in the declared validation matrix."
  - "`bunx tsc --noEmit` exits 0."
- shipped-in: `beb94fc9cba7`
- criterion-evidence: 3 fail tools/scripts/ci/rust-all-targets.spec.ts @4b2ecea
- ledger: {"activeMs":258148,"agent":"gpt-6.2-sol","at":"2026-12-10T22:36:22.148Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-26c7fcd3-S2/rust-local-integration-gate","wallMs":258148}
- ledger: {"activeMs":20062,"agent":"mai-code-2","at":"2026-12-10T21:05:25.062Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/x-26c7fcd3-S2/rust-all-target-ci-gate","wallMs":20062}

## acceptance

- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0.
- `cargo test --release --test render_stage_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 and proves head staging remains structural.
- `cargo test --release --test render_stage_structural_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 after the initializer adopts the contract-owned default.
- `bun tools/scripts/ci/workflows.script.ts` exits 0 and proves core CI runs `cargo check --locked --all-targets --manifest-path core/Cargo.toml` before core tests.
- `bun tools/scripts/ci/rust-all-targets.script.ts` exits 0 after compiling every Rust target in the current tree and propagates a failing Cargo verdict.
- `bun test tools/scripts/ci/rust-all-targets.spec.ts --bail` proves Rust, toolchain, fixture and gate changes select Cargo, docs-only changes skip Cargo in a Delendai merge candidate, and missing evidence requires Cargo.
- `delendai validate` exits 0 and records the real Rust compile gate in the declared validation matrix.
- `bunx tsc --noEmit` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-10T20:53:21.762Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/x-26c7fcd3-all/external-audit-hardening"}
