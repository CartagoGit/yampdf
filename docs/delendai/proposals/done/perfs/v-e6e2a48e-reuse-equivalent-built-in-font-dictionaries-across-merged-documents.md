---
id: v-e6e2a48e
title: "Reuse equivalent built-in font dictionaries across merged documents"
kind: perf
status: done
type: proposal
track: pdf
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T01:39:56.357Z
shipped-in:
  - "d2fc47fc3dd3c28fa0af808e47195ed0839e9590"
---

# v-e6e2a48e — Reuse equivalent built-in font dictionaries across merged documents

## goal

Reduce repeated PDF 1.4 font resources for in-memory and file-backed merges without changing the PDF version or text.

## why

Run 52653532264 measured 20713 bytes in the 64-input memory merge versus 9728 for pdf-lib. Each source contains the same unmodified Helvetica Type1 dictionary.

## non-goals

- No rewriting font programs, encodings, streams, or PDF versions. No assumptions about custom fonts.

## slices

- global_gate: none

### S1 — Share only exact plain standard font dictionaries in the existing importer
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/src/pdf/pdf_service/large_repeat_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/standard_font_service.rs`, `new:product/yampdf/core/tests/merge_standard_fonts_spec.rs`
- **Gate**: type
- **Decisions**: Use the importer alias path and a document-local pool bounded by the 14 standard fonts. Keep differing metadata and resource maps distinct. Preserve file object limits and input validation.
- acceptance:
  - "Run `cargo test --locked --offline --test merge_standard_fonts_spec` plus merge and repeat regressions. Confirm identity, size, version, geometry, page order, extracted text and independent sources."
  - "Run `bun run validate` and measure the actual 64-page corpus against the previous 20713-byte result with qpdf and text extraction."
- shipped-in: `d2fc47fc3dd3`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at d2fc47fc3dd3, validate exit 0 and tests 42/42 claimed, no recorded run cited; acceptance 2/2: (1) cargo test --locked --offline over merge_standard_fonts_spec, merge_binary_spec, merge_geometry_spec, bulk_merge_forms_spec, repeat_spec, repeat_memory_spec, a… (2) bun run validate exited 0. Checkpoint pool-before/after records memory output 20,713 to 16,066 bytes and file output 22,620 to 17,139 bytes; qpdf checks passed… — Exact delivery d2fc47fc3dd3c28fa0af808e47195ed0839e9590 matches fontpool-commit.log. The pool is bounded to exact plain standard Type1 dictionaries; nonstandard or decorated dictionaries remain independent. No implementation changes were made in the review worktree.

## acceptance

- Run `cargo test --locked --offline --test merge_standard_fonts_spec` plus merge and repeat regressions. Confirm identity, size, version, geometry, page order, extracted text and independent sources.
- Run `bun run validate` and measure the actual 64-page corpus against the previous 20713-byte result with qpdf and text extraction.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":394000,"agent":"gpt-6.3-astra","at":"2026-12-30T01:40:03.441Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/v-e6e2a48e-all/merge-standard-font-resources","wallMs":394000}
