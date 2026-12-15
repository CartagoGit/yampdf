---
id: f-54ae881d
title: "f-15f15f8b S1 follow-up: Add bounded catalog inventory to the inspect contract"
kind: feat
status: ready
type: proposal
track: core
date: 2026-12-15
follows: f-15f15f8b S1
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
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `new:product/yampdf/core/tests/inspect_catalog_spec.rs`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction. — proven by a spec `delendai work deliver` runs"
  - "Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible. — proven by a spec `delendai work deliver` runs"
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction.
- Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible.
