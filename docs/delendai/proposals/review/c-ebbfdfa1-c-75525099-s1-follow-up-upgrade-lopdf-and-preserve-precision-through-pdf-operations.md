---
id: c-ebbfdfa1
title: "c-75525099 S1 follow-up: Upgrade lopdf and preserve precision through PDF operations"
kind: chore
status: review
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
- **Status**: review
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/pdf/compose_service.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/compose_affine_spec.rs`, `product/yampdf/core/tests/compose_fidelity_spec.rs`, `product/yampdf/core/tests/inspect_geometry_spec.rs`, `product/yampdf/core/tests/merge_binary_spec.rs`, `product/yampdf/core/tests/merge_geometry_spec.rs`
- **Gate**: e2e
- **Decisions**: Keep the integrated lopdf code and refresh the certification scope to the canonical product directory. The network-disabled cumulative toolbox passed the relocated all-target check and 45 tests on the exact core tree at 41158740.
- acceptance:
  - "`cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0 on the relocated core without changing Cargo.lock."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order."
- shipped-in: `2d40f7a426a53a6df314d6cbfdf5525bb4cbe85b`
- ledger: {"activeMs":803569,"agent":"gpt-6.2-sol","at":"2026-12-12T18:55:37.569Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-ebbfdfa1-S1/c-75525099-s1-follow-up-upgrade-lopdf-and","wallMs":803569}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes.
- `cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order.
- `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0 on the relocated core without changing Cargo.lock.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order.
