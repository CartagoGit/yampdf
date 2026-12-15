---
id: f-37811ddc
title: "Certify and approve merged PDFs while preserving supported editable fields"
kind: feat
status: review
type: proposal
track: core
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T05:49:05.742Z
---

# f-37811ddc — Certify and approve merged PDFs while preserving supported editable fields

## goal

Allow the optional signing worker to certify a supported unsigned file-backed merge output, then append the existing distinct-authorized approval revision, without deleting editable fields, appearances or links.

## why

File-backed merge now produces and verifies 150,000-page outputs containing editable terminal text widgets. The signing core currently rejects every catalog with an AcroForm before contacting an authorized signer. Removing that check alone would be incorrect because the certification revision currently replaces the form dictionary. Reuse the already bounded unsigned text-form policy and preserve the original referenced objects when adding the two reserved signature fields.

## non-goals

- Use real owner or YamPdf signing credentials, or enable signing in standard worker artifacts.
- Retroactively preserve the signature validity of a signed input after merging, add XFA/rich-text signing, flatten forms, or relax existing signature, provenance and document size limits.

## slices

- global_gate: none

### S1 — Preserve a bounded compatible unsigned form through incremental certification and approval
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_signer.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_form_service.rs`, `product/yampdf/core/tests/worker_signing_spec.rs`, `product/yampdf/core/tests/bulk_merge_forms_spec.rs`, `docs/quality.md`, `new:product/yampdf/core/tests/support/bulk_pdf_form_fixture_helper.rs`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec` proves configured synthetic certification then distinct approval on a real file-backed merge with editable fields, exact predecessor and certification bytes, unchanged field names/values/appearances and page geometry/links, and existing trust/ByteRange checks."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec` verifies explicit refusal and no partial output or signing callback on existing signatures, conflicting reserved names, malformed or unsupported forms and mismatched authorization."
  - "`bun run validate` passes, and a documented reproducible Linux controlled test reports separate merge, certification, approval and independent verification timing and memory for the largest admitted signed fixture that stays within the unchanged byte budget."
- ledger: {"activeMs":699501,"agent":"gpt-6-luna","at":"2026-12-15T17:26:15.501Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-37811ddc-S1/preserve-editable-form-signing","wallMs":699501}
- shipped-in: `c906677fc5b9`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec` proves configured synthetic certification then distinct approval on a real file-backed merge with editable fields, exact predecessor and certification bytes, unchanged field names/values/appearances and page geometry/links, and existing trust/ByteRange checks.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --features pdf-signatures --test worker_signing_spec` verifies explicit refusal and no partial output or signing callback on existing signatures, conflicting reserved names, malformed or unsupported forms and mismatched authorization.
- `bun run validate` passes, and a documented reproducible Linux controlled test reports separate merge, certification, approval and independent verification timing and memory for the largest admitted signed fixture that stays within the unchanged byte budget.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T05:49:15.103Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-37811ddc-all-G2/certify-merged-editable-forms"}
