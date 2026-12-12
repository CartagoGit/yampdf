---
id: x-537e5748
title: "Preserve effective PDF versions in composed and repeated pages"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T09:56:05.175Z
---

# x-537e5748 — Preserve effective PDF versions in composed and repeated pages

## goal

Carry the effective version of each source into the rebuilt output produced by native compose and repeat.

## why

The package compose operation on the valid Catalog 1.7 fixture produced PDF 1.5 in both the raw header and Poppler. Native repeat also creates a 1.5 document and replaces the source catalog. Use the same version helper as x-2a32668b, which repairs merge, arrangement and split.

## non-goals

- This slice addresses the PDF version header in the two remaining rebuild paths.

## slices

- global_gate: none

### S1 — Use the shared effective PDF version for compose and repeat
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/compose_service.rs`, `product/yampdf/core/tests/page_arrangement_spec.rs`
- **Gate**: e2e
- **Decisions**: When the x-2a32668b helper is available, reuse it through one module-level function that raises the destination from its existing serialization floor. Apply it when each compose source is loaded and once for repeat. Reuse the versioned source fixture for both outputs.
- acceptance:
  - "`cargo test --locked --offline --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test compose_import_spec -- --test-threads=1` verifies the version floor, preserved output geometry, and repeated page sequences."
  - "`bun run validate` passes, and `pdfinfo` on composed output from the synthetic Catalog 1.7 source reports 1.7."
- ledger: {"activeMs":91776,"agent":"gpt-6.2-sol","at":"2026-12-12T10:07:17.776Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-537e5748-S1/preserve-effective-pdf-versions-in-composed-and","wallMs":91776}
- shipped-in: `4138afc6880e`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `cargo test --locked --offline --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test compose_import_spec -- --test-threads=1` verifies the version floor, preserved output geometry, and repeated page sequences.
- `bun run validate` passes, and `pdfinfo` on composed output from the synthetic Catalog 1.7 source reports 1.7.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T09:56:10.028Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-537e5748-all/work"}
