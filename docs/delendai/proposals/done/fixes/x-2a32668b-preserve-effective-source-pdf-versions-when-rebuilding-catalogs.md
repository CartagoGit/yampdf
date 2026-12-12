---
id: x-2a32668b
title: "Preserve effective source PDF versions when rebuilding catalogs"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T09:48:28.541Z
shipped-in:
  - "7cbdabc31ccf5138495d9ac6ec995254c1c38913"
---

# x-2a32668b — Preserve effective source PDF versions when rebuilding catalogs

## goal

Retain a source PDF's effective version floor in merge, bulk streaming merge, selected page arrangement, and split.

## why

An actual worker merged a valid PDF with a 1.4 header and Catalog /Version /1.7 into a PDF that Poppler reported as 1.5. ISO 32000-1 Table 28 specifies the Catalog Version Name as the effective version when it is later than the header. See https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf#page=81 and https://pdfa.org/pdf-versions/. This is a follow-up to the f-458c2f99 S1 review.

## non-goals

- Do not change compose, public arguments, output framing, ordering, page graph limits, or supported document-level features.
- Do not retain the old catalog or relax validation of invalid references.

## slices

- global_gate: none

### S1 — Carry the late Catalog version across rebuilt page outputs
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/tests/page_arrangement_spec.rs`
- **Gate**: e2e
- **Decisions**: Resolve the Catalog Version through lopdf's bounded dereference. Take the greater valid version, recognizing defined PDF version Names and falling back to the original header for malformed and lower values. Preserve the existing header parsing and writer limits. Treat Version as permitted metadata for arrange while rejecting the same unrelated Catalog features. Use one effective-version helper for the two merge paths, selected arrange staging, and split.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec -- --test-threads=1` verifies valid direct and indirect raises, lower and malformed fallback, and preserves output geometry and ordering through in-memory merge, streaming file merge, selected arrange, and split."
  - "`bun run validate` passes. Record an independent Poppler comparison for the original valid synthetic PDF and the rebuilt output on the tested worker revision."
- ledger: {"activeMs":257529,"agent":"gpt-6.2-sol","at":"2026-12-12T09:57:44.529Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-2a32668b-S1/preserve-effective-source-pdf-versions-when","wallMs":257529}
- shipped-in: `57f05aec1a6a`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 7cbdabc31ccf, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) page_arrangement_spec passed 7/7 tests covering direct/indirect effective versions, fallback, geometry, merge, arrange and split. (2) bun run validate passed. Independent pdfinfo: original header 1.4/effective 1.7 and rebuilt worker merge header 1.7/effective 1.7; both reported 1 page and 282… — Verified the exact page_arrangement spec and an independent Poppler comparison. Original synthetic PDF had header 1.4 with effective Poppler 1.7; rebuilt worker merge had header and effective Poppler 1.7, with identical page size.

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec -- --test-threads=1` verifies valid direct and indirect raises, lower and malformed fallback, and preserves output geometry and ordering through in-memory merge, streaming file merge, selected arrange, and split.
- `bun run validate` passes. Record an independent Poppler comparison for the original valid synthetic PDF and the rebuilt output on the tested worker revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T09:48:35.661Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-2a32668b-all/preserve-effective-pdf-version"}
