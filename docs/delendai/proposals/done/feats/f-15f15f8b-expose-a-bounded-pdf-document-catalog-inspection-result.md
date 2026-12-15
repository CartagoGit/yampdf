---
id: f-15f15f8b
title: "Expose a bounded PDF document catalog inspection result"
kind: feat
status: done
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T23:44:18.679Z
shipped-in:
  - "053d59d78a18"
---

# f-15f15f8b — Expose a bounded PDF document catalog inspection result

## goal

Extend the opt-in inspect operation with a bounded document catalog inventory covering document metadata, page labels, bookmark titles and destinations, form field names, and embedded-file descriptors without extracting files.

## why

The current inspect contract reports only page count, physical boxes, and encryption. Users who need to audit or navigate an existing PDF still need external tools to discover catalog-level structure.

## non-goals

- Do not extract or write embedded files.
- Do not render pages or launch the engine.
- Do not expose unbounded recursive PDF object graphs or unrestricted strings.

## slices

- global_gate: none

### S1 — Add bounded catalog inventory to the inspect contract
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `new:product/yampdf/core/tests/inspect_catalog_spec.rs`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction."
  - "Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible."
- shipped-in: `053d59d78a18`
- ledger: {"activeMs":3182000,"agent":"gpt-5.6-luna","at":"2026-12-15T06:40:29.401Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-15f15f8b-S1/bounded-pdf-catalog-inspection","wallMs":5349000}
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- follow-up: f-54ae881d
- review-log: requested_changes by mai-code-2-flash — Unmet: Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction.: The literal command selected 0 tests: the sole catalog integration test is named catalog_is_absent_by_default_and_bounded_opt_in_is_deterministic in product/yampdf/core/tests/inspect_catalog_spec.rs:73, which does not match inspect_catalog, and the catalog binary reported 0 passed / 1 filtered. The same test…; unmet: Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. => The literal command selected 0 tests: the sole catalog integration test is named catalog_is_absent_by_default_and_bounded_opt_in_is_deterministic in product/yampdf/core/tests/inspect_catalog_spec.rs:73, which does not match inspect_catalog, and the catalog binary reported 0 passed / 1 filtered. The same test fixture has a zero-page synthetic PDF and asserts bookmark destinations as None at :81, while no assertions cover maximum metadata entries, long metadata/text/key bytes, nested name/page-label/catalog structures, form depth/cycles, or resolved destinations.; unmet: Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible. => `bun run validate` passed, and the neutral schema/capability/SDK projections are synchronized, but default Rust source compatibility is broken: InspectResult at product/yampdf/core/src/pdf/pdf_service.rs:63-67 gained public catalog: Option<CatalogInspection>, compared with the prior three-field shape, and default construction now requires catalog: None at :281. This breaks downstream Rust struct literals and does not preserve the prior Rust InspectResult shape.

## acceptance

- Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction.
- Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T23:44:23.578Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/f-15f15f8b-all/bounded-pdf-catalog-inspection"}
