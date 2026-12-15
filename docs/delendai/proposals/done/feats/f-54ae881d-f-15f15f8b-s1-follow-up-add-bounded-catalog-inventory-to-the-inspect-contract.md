---
id: f-54ae881d
title: "f-15f15f8b S1 follow-up: Add bounded catalog inventory to the inspect contract"
kind: feat
status: done
type: proposal
track: core
date: 2026-12-15
follows: f-15f15f8b S1
shipped-in:
  - "694c7903e996"
---

# f-54ae881d — f-15f15f8b S1 follow-up: Add bounded catalog inventory to the inspect contract

## goal

Meet the criteria mai-code-2-flash found unmet in f-15f15f8b S1:

- Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction.: The literal command selected 0 tests: the sole catalog integration test is named catalog_is_absent_by_default_and_bounded_opt_in_is_deterministic in product/yampdf/core/tests/inspect_catalog_spec.rs:73, which does not match inspect_catalog, and the catalog binary reported 0 passed / 1 filtered. The same test fixture has a zero-page synthetic PDF and asserts bookmark destinations as None at :81, while no assertions cover maximum metadata entries, long metadata/text/key bytes, nested name/page-label/catalog structures, form depth/cycles, or resolved destinations.
- Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible.: `bun run validate` passed, and the neutral schema/capability/SDK projections are synchronized, but default Rust source compatibility is broken: InspectResult at product/yampdf/core/src/pdf/pdf_service.rs:63-67 gained public catalog: Option<CatalogInspection>, compared with the prior three-field shape, and default construction now requires catalog: None at :281. This breaks downstream Rust struct literals and does not preserve the prior Rust InspectResult shape.

## why

The review of f-15f15f8b S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-15f15f8b: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Add bounded catalog inventory to the inspect contract
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/inspect_catalog_spec.rs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs"
  - "Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":1665386,"agent":"gpt-5.6-luna","at":"2026-12-15T07:55:17.386Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-54ae881d-S1/f-15f15f8b-s1-follow-up-add-bounded-catalog","wallMs":1665386}
- shipped-in: `694c7903e996`
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- follow-up: f-963f84bf
- review-log: requested_changes by mai-code-2-flash — Exact merge 9fab92b85d8e7bd92db2bf2e01e1817272d343e0 reviewed in worktree ~/_projects/yampdf/.cache/delendai/.worktrees/mai-code-2-flash-batch-all-g117. Cargo literal filter: inspect_catalog_spec.rs ran 3 tests and 3 passed; the other Cargo targets were filtered. bun run validate from the worktree: PASS. Exact first-parent delta restores InspectResult to the original pages/boxesMm/encrypted three-field shape and moves catalog to CatalogInspectResult plus opt-in worker projection. Worker includeCatalog remains false by default and opt-in exposes catalog; invalid includeCatalog behavior remains guarded. Names/PageLabels implementation visits leaf arrays only, with no nested tree traversal. Independent .NET package evidence remains retained by the implementer in ~/_projects/yampdf/.cache/yampdf/checkpoints/release-0.29.0/f54-dotnet-catalog.1se2cQ/evidence.md and its referenced digests/logs; no SDK replay was run.; unmet: Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs => Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs — unmet: the literal filter selects 3 passed catalog integration tests, but the fixtures do not prove the documented traits. The 300 leading Null roots trigger the 256-node entry cap before references, cycle, or nested depth are reached; the metadata fixture has 80+ entries and an oversized key that may be after the 64-entry cutoff, with no oversized value or distinct exact-4096 control. Catalog /Names and /PageLabels are tested only with leaf arrays (no nested name or number trees); the embedded-files fixture contains a name plus an empty dictionary and no extracted content assertion or descriptor payload test; bookmark resolution is proven only for the one leaf Dest fixture, while the First/Second outline fixture still has the linked Next title and a resolved page; no nested destination/name tree proof exists. The 64-node and 4096-byte limits are not actually accepted by the claimed exercises because the relevant probes are cutoff/preparatory or absent.

## acceptance

- Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction.
- Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible.
