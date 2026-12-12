---
id: c-75525099
title: "Upgrade the PDF backend to lopdf 0.48"
kind: chore
status: done
type: proposal
track: security
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T00:20:26.927Z
shipped-in:
  - "23be5f823695"
---

# c-75525099 — Upgrade the PDF backend to lopdf 0.48

## goal

Apply the audited Dependabot upgrade from PR #21 while preserving the YamPdf contract and real-valued page geometry.

## why

The lockfile-only Dependabot change leaves five Rust type errors because lopdf 0.48 widened PDF real numbers to f64. YamPdf should preserve the precision through inherited page geometry and imposition. The exact upstream pin and source are at https://docs.rs/crate/lopdf/0.48.0/source/src/object.rs.

## non-goals

- No unrelated dependency upgrades, worker protocol revisions, output normalization, or external publication.

## slices

- global_gate: none

### S1 — Upgrade lopdf and preserve precision through PDF operations
- **Status**: done
- **Files**: `core/Cargo.toml`, `core/Cargo.lock`, `core/src/pdf/compose_service.rs`, `core/src/pdf/pdf_service.rs`, `core/tests/compose_affine_spec.rs`, `core/tests/compose_fidelity_spec.rs`, `core/tests/inspect_geometry_spec.rs`, `core/tests/merge_binary_spec.rs`, `core/tests/merge_geometry_spec.rs`
- **Gate**: e2e
- **Decisions**: Replace redundant number conversion with the backend's integer-or-real f64 accessor. Retain the existing inheritance, fallback, millimetre rounding, stable errors and binary merge order, and avoid narrowing generated boxes or imported precision.
- acceptance:
  - "`cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes."
  - "`cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order."
  - "`bun run test:fixtures` and `bun run test:worker` exit 0 with qpdf geometry and all three binding contracts."
- ledger: {"activeMs":128017,"agent":"gpt-6.2-sol","at":"2026-12-11T00:35:56.017Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-75525099-S1/lopdf-0-48-precision","wallMs":128017}
- shipped-in: `23be5f823695`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- follow-up: c-ebbfdfa1
- review-log: requested_changes by gpt-6-luna — This metadata request does not allege a PDF behavior failure in delivery 2d40f7a426a53a6df314d6cbfdf5525bb4cbe85b. Historical targeted receipts show the trial patch passed 42/42 tests; hosted certificate candidate 5a6e1730ace798d1dd0610c7ee24ea24f3ad07c5 covers the delivery and records core-suite plus bindings-tier1 success for all-target check, fixtures and worker parity. Preserve those receipts when updating the paths.; unmet: `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes. => The manifest and declared Files paths are stale on current develop: f08ddf35249b renamed core/Cargo.toml to product/yampdf/core/Cargo.toml. Update this criterion to the current manifest path and update all nine S1 Files entries to product/yampdf/core/... so review verification resolves.; unmet: `cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order. => The manifest path is stale on current develop after f08ddf35249b relocated the core to product/yampdf/core. Update this criterion to use product/yampdf/core/Cargo.toml and current S1 Files paths; then the command can be rerun and its evidence recorded against the current tree.
- review-attribution: gpt-6.2-sol from commit 2d40f7a426a5 names refs/heads/wip/implement/gpt-6.2-sol/c-75525099-S1/lopdf-0-48-precision (2d40f7a426a53a6df314d6cbfdf5525bb4cbe85b), opened by gpt-6-luna

## acceptance

- `cargo check --locked --all-targets --manifest-path core/Cargo.toml` exits 0 with only lopdf's required lockfile changes.
- `cargo test --locked --manifest-path core/Cargo.toml --test inspect_geometry_spec --test merge_geometry_spec --test merge_binary_spec --test compose_affine_spec --test compose_fidelity_spec --test compose_import_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and checks fractional UserUnit precision, inherited geometry, content and merge order.
- `bun run test:fixtures` and `bun run test:worker` exit 0 with qpdf geometry and all three binding contracts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T00:20:30.374Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-75525099-all/work"}
