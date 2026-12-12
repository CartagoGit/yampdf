---
id: c-ebbfdfa1
title: "c-75525099 S1 follow-up: Upgrade lopdf and preserve precision through PDF operations"
kind: chore
status: ready
type: proposal
track: security
date: 2026-12-12
follows: c-75525099 S1
---

# c-ebbfdfa1 — c-75525099 S1 follow-up: Upgrade lopdf and preserve precision through PDF operations

## goal

Meet the criteria gpt-6-luna found unmet in c-75525099 S1:

- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes.: The manifest and declared Files paths are stale on current develop: f08ddf35249b renamed core/Cargo.toml to product/yampdf/core/Cargo.toml. Update this criterion to the current manifest path and update all nine S1 Files entries to product/yampdf/core/... so review verification resolves.
- `cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order.: The manifest path is stale on current develop after f08ddf35249b relocated the core to product/yampdf/core. Update this criterion to use product/yampdf/core/Cargo.toml and current S1 Files paths; then the command can be rerun and its evidence recorded against the current tree.

## why

The review of c-75525099 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-75525099: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Upgrade lopdf and preserve precision through PDF operations
- **Status**: pending
- **Files**: `core/Cargo.toml`, `core/Cargo.lock`, `core/src/pdf/compose_service.rs`, `core/src/pdf/pdf_service.rs`, `core/tests/compose_affine_spec.rs`, `core/tests/compose_fidelity_spec.rs`, `core/tests/inspect_geometry_spec.rs`, `core/tests/merge_binary_spec.rs`, `core/tests/merge_geometry_spec.rs`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes. — proven by a spec `delendai work deliver` runs"
  - "`cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order. — proven by a spec `delendai work deliver` runs"

## acceptance

- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes.
- `cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order.
