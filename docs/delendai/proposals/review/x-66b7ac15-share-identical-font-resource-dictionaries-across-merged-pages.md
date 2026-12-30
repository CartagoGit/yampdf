---
id: x-66b7ac15
title: "Share identical font resource dictionaries across merged pages"
kind: fix
status: review
type: proposal
track: pdf
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T05:26:41.855Z
---

# x-66b7ac15 — Share identical font resource dictionaries across merged pages

## goal

Reduce serialized size of uniform in-memory merges without changing the PDF version, text, references or page order.

## why

Certified refresh 52684653994 measured 16002 bytes versus 9657 on 64 pages. Identical direct page resources are serialized repeatedly after font deduplication.

## non-goals

- No rewriting of mixed resource graphs or changes to bulk streaming limits.

## slices

- global_gate: none

### S1 — Share uniform direct font dictionaries after reference validation
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/standard_font_service.rs`, `product/yampdf/core/tests/merge_standard_fonts_spec.rs`
- **Gate**: type
- **Decisions**: Match bounded plain font maps by exact names and remapped indirect object IDs. Keep original pages for mixed resources.
- acceptance:
  - "Run `cargo test --test merge_standard_fonts_spec` and compare the real 10 and 64 page fixtures with independent PDF validation."
- shipped-in: `81834b9eddc6`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --test merge_standard_fonts_spec` and compare the real 10 and 64 page fixtures with independent PDF validation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":281149,"agent":"gpt-6.3-astra","at":"2026-12-30T05:26:48.597Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-66b7ac15-all/share-font-resource-maps","wallMs":281149}
