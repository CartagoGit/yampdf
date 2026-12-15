---
id: x-04b1afaf
title: "Preserve editable AcroForms in file-backed PDF merge"
kind: fix
status: review
type: proposal
track: core
date: 2026-12-15
delendai-version: 0.4.25
createdAt: 2026-12-15T03:19:25.601Z
---

# x-04b1afaf — Preserve editable AcroForms in file-backed PDF merge

## goal

Preserve a bounded subset of editable AcroForm text fields and explicit local page links in the native mergeFiles worker. Ensure copies remain independently addressable and provide deterministic small fixtures for the file-backed stress oracle.

## why

The file-backed writer currently imports page-reachable objects and emits a Catalog containing only Pages. A December 15 canary using the hash-verified published v0.27.0 Linux x64 glibc worker (core 0.11.2, worker SHA-256 fa79ace568f9a4b3479f01048dac0f8c844be36b7396b10aa925791725bfca6b) supplied the same generated one-page AcroForm PDF twice. The worker returned success. Poppler pdfinfo reported AcroForm for the source and none for the two-page output. Inspection showed the two direct link destinations already follow their corresponding output page references. The 150,000 and 200,000 archived capacity runs used distinct fixed-size text PDFs. The all-semantics benchmark f-6b87c664 requires a fixed worker that preserves interactive form registrations.

## non-goals

- Keep this change scoped to mergeFiles. In-memory merge, split, arrangement, bindings, and benchmark rollout have their own acceptance.
- Full AcroForm compatibility, signatures, XFA, scripting, calculations, named destinations, and arbitrary field trees are outside this first implementation.
- Retain existing file merge contracts, limits, and atomic output. Full 150,000-input certification and throughput claims remain in f-6b87c664.

## slices

- global_gate: none

### S1 — Keep supported text fields and links in the staged native merge
- **Status**: review
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `new:product/yampdf/core/src/pdf/pdf_service/bulk_merge_form_service.rs`, `new:product/yampdf/core/tests/bulk_merge_forms_spec.rs`, `docs/planning/03-api-contract.md`
- **Gate**: type
- **Decisions**: Reuse lopdf 0.48 and existing page/object remapping, staging, and worker error paths. Extend the single-pass writer with output field references and bounded form-wide resources under the same object, graph, xref and output budgets. Preserve supported terminal text fields with explicit widget ownership, values, flags, appearance and declared Helvetica default resources. Scope the first implementation to a single compatible default resource set. Assign deterministic unique field names by source ordinal, preserving single-source names where unambiguous. Use the existing error contract to return an indexed diagnostic for AcroForm shapes outside that subset. Direct explicit page destinations and existing URI annotations remain valid. Enforce budget and progress checkpoints while collecting and emitting form data. Reuse the one existing toolbox for independent qpdf verification.
- acceptance:
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_forms_spec` verifies mixed plain and form inputs in source order, distinct forms with colliding field names, exact repeated paths yielding independent field registrations, correct widget Parent and P links, retained values/default resources/appearances, and direct link destinations resolved to their intended remapped page objects. Include URI preservation and field-free input controls."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_forms_spec` also proves unsupported or malformed forms report the source index and produce no new output or leave an existing overwrite target intact. Exercise a small object/byte limit and cancellation cleanup under the existing staging rules."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_forms_spec independent_qpdf_forms -- --ignored --exact` runs independent qpdf syntax and structural checks in the existing toolbox, checking Catalog AcroForm, distinct field ownership and values, link target object IDs, and order with fresh synthetic PDFs."
  - "`cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_benchmark_spec` and `bun run validate` pass."
- ledger: {"activeMs":263329,"agent":"gpt-6-luna","at":"2026-12-15T03:34:00.329Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-04b1afaf-S1/preserve-editable-acroforms-in-file-backed-pdf","wallMs":263329}
- shipped-in: `a5bd76e97234`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_forms_spec` verifies mixed plain and form inputs in source order, distinct forms with colliding field names, exact repeated paths yielding independent field registrations, correct widget Parent and P links, retained values/default resources/appearances, and direct link destinations resolved to their intended remapped page objects. Include URI preservation and field-free input controls.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_forms_spec` also proves unsupported or malformed forms report the source index and produce no new output or leave an existing overwrite target intact. Exercise a small object/byte limit and cancellation cleanup under the existing staging rules.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_forms_spec independent_qpdf_forms -- --ignored --exact` runs independent qpdf syntax and structural checks in the existing toolbox, checking Catalog AcroForm, distinct field ownership and values, link target object IDs, and order with fresh synthetic PDFs.
- `cargo test --locked --manifest-path product/yampdf/core/Cargo.toml --test bulk_merge_benchmark_spec` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T03:19:30.731Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-04b1afaf-all-G2/preserve-file-merge-acroforms"}
