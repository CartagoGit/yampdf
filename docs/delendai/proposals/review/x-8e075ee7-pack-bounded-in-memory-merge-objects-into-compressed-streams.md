---
id: x-8e075ee7
title: "Pack bounded in-memory merge objects into compressed streams"
kind: fix
status: review
type: proposal
track: pdf
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T06:45:33.655Z
---

# x-8e075ee7 — Pack bounded in-memory merge objects into compressed streams

## goal

Reduce repeated page syntax in multi-page output without changing the existing PDF version floor or page semantics.

## why

Refresh 52695137131 measured 15153 bytes versus 9657 on 64 pages. The writer emits each page as a standalone dictionary.

## non-goals

- No rewriting of mixed resource graphs or changes to bulk streaming limits.

## slices

- global_gate: none

### S1 — Compress eligible merged dictionaries with the existing writer
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/tests/merge_standard_fonts_spec.rs`
- **Gate**: type
- **Decisions**: Bound packing work and skip indirect lengths or unsupported graphs. Preserve the streaming file path and use independent qpdf, text, geometry and pixel checks.
- acceptance:
  - "Run `cargo test --test merge_standard_fonts_spec` and compare the real 10 and 64 page fixtures with independent PDF validation."
- shipped-in: `db08134c8787`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --test merge_standard_fonts_spec` and compare the real 10 and 64 page fixtures with independent PDF validation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":263434,"agent":"gpt-6.3-astra","at":"2026-12-30T06:45:41.542Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-8e075ee7-all/pack-merge-objects","wallMs":263434}
