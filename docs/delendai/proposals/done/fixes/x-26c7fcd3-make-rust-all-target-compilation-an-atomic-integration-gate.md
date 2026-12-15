---
id: x-26c7fcd3
title: "Make Rust all-target compilation an atomic integration gate"
kind: fix
status: done
type: proposal
track: ci
date: 2026-12-10
delendai-version: 0.4.19
createdAt: 2026-12-10T20:53:18.506Z
shipped-in:
  - "b87d3283547a"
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
- review-state: delegated
- review-implementer: mai-code-2
- review-reviewer: mai-code-2-flash
- follow-up: x-417afa2a
- review-log: requested_changes by mai-code-2-flash — S1 changes in G25: behavior fully verified on current paths (all-targets check0, render_stage_spec10/10, render_stage_structural_spec5/5), but all three acceptance commands and the declared Files still reference the renamed core/ paths; amend them to product/yampdf/core as they stand.; unmet: `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0. => the literal command fails with `manifest path core/Cargo.toml does not exist` (renamed under product/yampdf/core); cargo check --locked --all-targets on product/yampdf/core/Cargo.toml exited 0; unmet: `cargo test --release --test render_stage_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 and proves head staging remains structural. => the literal command fails on the same removed core/Cargo.toml path; the real-path run passed10/10; unmet: `cargo test --release --test render_stage_structural_spec --manifest-path core/Cargo.toml -- --test-threads=1` exits 0 after the initializer adopts the contract-owned default. => the literal command fails on the same removed core/Cargo.toml path; the real-path run passed5/5
- review-attribution: mai-code-2 from commit 4527a43ba2e2 names refs/heads/wip/implement/mai-code-2/x-26c7fcd3-S1/rust-all-target-initializers (4527a43ba2e253ff80e9d09cdb8a44821a6d79b1), opened by mai-code-2-flash

### S2 — Make all-target compilation an enforced PR and local gate
- **Status**: done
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
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 3 fail tools/scripts/ci/rust-all-targets.spec.ts @4b2ecea
- review-log: approved by gpt-5.6-luna — verified at b87d3283547a, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 5/5: (1) exit 0 in the review worktree AFTER merging origin/develop (so against b87d3283's tree); pr.yml runs cargo check --locked --all-targets --manifest-path product… (2) exit 0 (Finished dev profile across targets, dedicated ignored check target dir) (3) 4 passed 0 failed (31 expects) exit 0, same tree (4) delendai.config.json declares bun tools/scripts/ci/rust-all-targets.script.ts; the gate ran for real as certification of my previous pack landing (7d3eb9d5→d66… (5) exit 0, same tree — All five criteria verified in the review worktree against the re-delivery b87d3283547a (my origin/develop merge included it before the runs): workflow audit proves the all-target core check, the dedicated script compiles every target and propagates failures, the spec proves select/skip/conservative classification, the gate is declared in the matrix and executes as real certification on pack landings, tsc clean
- review-attribution: gpt-6.2-sol from commit b87d3283547a names refs/heads/wip/implement/gpt-6.2-sol/x-26c7fcd3-S2/rust-local-integration-gate (b87d3283547ab295668c13a39900bd3bbdf75633), opened by gpt-5.6-luna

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
