---
id: x-fdd434c4
title: "Avoid duplicate embedded TrueType programs across merged PDFs"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T03:45:02.030Z
---

# x-fdd434c4 — Avoid duplicate embedded TrueType programs across merged PDFs

## goal

Reduce merged output size while retaining page-specific font mappings and text.

## why

A two-copy resume import writes both identical compressed TrueType programs twice, even though their descriptors can safely reference one program.

## non-goals

- Do not change single-document rendering or pool descriptors, encodings or Unicode maps.

## slices

- global_gate: none

### S1 — Bound font program reuse in both merge paths
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/src/pdf/pdf_service/standard_font_service.rs`, `product/yampdf/core/tests/merge_standard_fonts_spec.rs`
- **Gate**: type
- **Decisions**: Restrict reuse to direct FontFile2 references with identical supported compressed streams. Limit hash work and retained identities.
- acceptance:
  - "Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test merge_standard_fonts_spec` for positive and negative reuse cases."
  - "Run `bun run validate` and compare extracted text and rendered pixels against the baseline."
- shipped-in: `5e3f6d853a04`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test merge_standard_fonts_spec` for positive and negative reuse cases.
- Run `bun run validate` and compare extracted text and rendered pixels against the baseline.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":258514,"agent":"gpt-6.3-astra","at":"2026-12-30T03:45:08.108Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-fdd434c4-all/pool-embedded-fonts","wallMs":258514}
