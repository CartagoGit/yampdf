---
id: f-e82ef2ac
title: "Add native page selection and rotation to the shared PDF toolkit"
kind: feat
status: ready
type: proposal
track: pdf-toolkit
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T19:16:05.894Z
---

# f-e82ef2ac — Add native page selection and rotation to the shared PDF toolkit

## goal

Assemble selected ranges into one PDF and rotate selected pages through one Rust operation that every certified SDK can call with the same semantics.

## why

YamPdf already handles file-backed and in-memory merge, contiguous split, inspection, imposition, and signing. A user assembling a report still cannot select, reorder, and rotate specific original pages into a single output through the shared contract. PHP PDF Toolkit, the PHP PDFtk wrapper and qpdf document useful page-selection, rotation, stamping and form workflows. Begin with page selection and rotation because they reuse existing PDF page import and geometry code without adding a separate engine. References: https://github.com/phpdftk/phpdftk, https://github.com/mikehaertl/php-pdftk, https://qpdf.readthedocs.io/en/stable/cli.html#page-selection.

## non-goals

- Add a PHP-specific PDF implementation, a second production PDF engine or mandatory command-line dependency.
- Claim existing digital signatures survive document edits or that imported bookmarks, interactive forms, tagged structure and named links are preserved unless proven separately.
- Implement stamping, form filling, redaction, encryption or OCR in this slice. These need independent file-fidelity and policy proofs before exposing cross-language contracts.
- Publish any package or binary.

## slices

- global_gate: none

### S1 — Select and rotate pages in a native PDF-only operation
- **Status**: pending
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `new:product/yampdf/core/tests/page_arrangement_spec.rs`
- **Gate**: e2e
- **Decisions**: Extract the existing explicit 1-based range normalization from split before adding page arrangement. Reuse the current page dictionary/resource materialization and ordered merge path. Declare ordered selections with finite input/range/output bounds and per-selection quarter-turn rotation relative to inherited page orientation. Validate the entire selection before output creation, preserve content and effective page boxes, and return a typed error for unsupported document-wide semantics. Do not silently flatten or re-sign files. Keep file operations opt-in and leave representation revisions to the release engine. Record qpdf as an independent test oracle only.
- acceptance:
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test worker_contract_spec -- --test-threads=1` covers repeated and reordered source pages, open-ended 1-based ranges, inherited rotation, blank selections, off-by-one bounds, missing inputs, typed rejection, native offline output and unaffected split/merge behavior."
  - "`bun run validate` passes and actual output pages are independently inspected for ordering, rotation and page geometry."

### S2 — Expose the operation through supported SDKs and the capability catalog
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/php/capability.json`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: e2e
- **Decisions**: Send the same neutral operation from existing clients. Publish literal capability metadata and examples only for proven entry points. Run public SDK parity against the native output and keep MCP/Preview generated snippets derived from this catalog. Subsequent Go, .NET and Java support follows independently certified offline packaging and may reuse the same fixture.
- acceptance:
  - "`bun run test:worker` verifies the same ordered geometry and typed input errors in the supported public SDKs through the shared native worker."
  - "`bun run validate` verifies catalog and example generation without duplicating implementation logic."

## acceptance

- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test worker_contract_spec -- --test-threads=1` covers repeated and reordered source pages, open-ended 1-based ranges, inherited rotation, blank selections, off-by-one bounds, missing inputs, typed rejection, native offline output and unaffected split/merge behavior.
- `bun run validate` passes and actual output pages are independently inspected for ordering, rotation and page geometry.
- `bun run test:worker` verifies the same ordered geometry and typed input errors in the supported public SDKs through the shared native worker.
- `bun run validate` verifies catalog and example generation without duplicating implementation logic.
