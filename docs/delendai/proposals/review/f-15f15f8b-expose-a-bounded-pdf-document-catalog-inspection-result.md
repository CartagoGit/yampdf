---
id: f-15f15f8b
title: "Expose a bounded PDF document catalog inspection result"
kind: feat
status: review
type: proposal
track: core
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T23:44:18.679Z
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
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `new:product/yampdf/core/tests/inspect_catalog_spec.rs`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/go/client.go`, `product/yampdf/bindings/go/client_test.go`, `product/yampdf/bindings/dotnet/src/YamPdfClient.cs`, `product/yampdf/bindings/dotnet/smoke/Program.cs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction."
  - "Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible."
- ledger: {"activeMs":2327401,"agent":"gpt-5.6-luna","at":"2026-12-15T06:40:29.401Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-15f15f8b-S1/bounded-pdf-catalog-inspection","wallMs":4494401}
- shipped-in: `053d59d78a18`
- review-state: in_review
- review-implementer: gpt-5.6-luna

## acceptance

- Scenario: `cargo test --manifest-path product/yampdf/core/Cargo.toml inspect_catalog --locked` proves deterministic metadata, page-label, bookmark title/destination, form-name, and embedded-file descriptor fixtures with explicit maximum depth/count/string limits and no extraction.
- Scenario: `bun run validate` passes with the neutral schema, capability registry, and all SDK result projections synchronized; existing inspect page/box/encryption behavior remains backward compatible.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-14T23:44:23.578Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/f-15f15f8b-all/bounded-pdf-catalog-inspection"}
