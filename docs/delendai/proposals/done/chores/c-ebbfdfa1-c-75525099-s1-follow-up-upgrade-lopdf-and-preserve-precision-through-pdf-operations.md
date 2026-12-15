---
id: c-ebbfdfa1
title: "c-75525099 S1 follow-up: Upgrade lopdf and preserve precision through PDF operations"
kind: chore
status: done
type: proposal
track: security
date: 2026-12-12
follows: c-75525099 S1
shipped-in:
  - "2d40f7a426a53a6df314d6cbfdf5525bb4cbe85b"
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
- **Status**: done
- **Files**: `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/src/pdf/compose_service.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/compose_affine_spec.rs`, `product/yampdf/core/tests/compose_fidelity_spec.rs`, `product/yampdf/core/tests/inspect_geometry_spec.rs`, `product/yampdf/core/tests/merge_binary_spec.rs`, `product/yampdf/core/tests/merge_geometry_spec.rs`
- **Gate**: e2e
- **Decisions**: Keep the integrated lopdf code and refresh the certification scope to the canonical product directory. The network-disabled cumulative toolbox passed the relocated all-target check and 45 tests on the exact core tree at 41158740.
- acceptance:
  - "`cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0 on the relocated core without changing Cargo.lock."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order."
- shipped-in: `2d40f7a426a53a6df314d6cbfdf5525bb4cbe85b`
- ledger: {"activeMs":803569,"agent":"gpt-6.2-sol","at":"2026-12-12T18:55:37.569Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-ebbfdfa1-S1/c-75525099-s1-follow-up-upgrade-lopdf-and","wallMs":803569}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 2d40f7a426a5, validate exit 0 and tests 45/45 claimed, no recorded run cited; acceptance 2/2: (1) exit 0 in the review worktree at the delivered merge (Finished dev profile); git status of Cargo.lock and Cargo.toml clean afterwards (2) all seven suites exit 0: inspect_geometry 5, merge_geometry 10, merge_binary 6, compose_affine 8, compose_fidelity 6, compose_import 5, pdf_parity 5 (inspect_r… — Both criteria verified in the review worktree at today's develop head: lopdf 0.47→0.48 with the manual num() helper replaced by Object::as_float_f64 (fractional precision preserved through MediaBox/CropBox/UserUnit inheritance), all-target check green with the lockfile untouched, and all 45 tests across the seven declared specs green including the real-render qpdf-oracle parity tests. The earlier pdf_parity failures were environmental: the worktree resolved its own package_home so the engine verify ran cold against a fresh 217MB copy (ensure pinned = ~23s under load 40+; the 30s digest budget tripped when a parallel agent pinned I/O). After giving the worktree a real engine copy and one warm ensure, all parity tests pass deterministically

## acceptance

- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes.
- `cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order.
- `cargo check --locked --all-targets --manifest-path product/yampdf/core/Cargo.toml` exits 0 on the relocated core without changing Cargo.lock.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order.
