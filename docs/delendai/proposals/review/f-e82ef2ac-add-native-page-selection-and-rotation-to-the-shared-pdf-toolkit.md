---
id: f-e82ef2ac
title: "Add native page selection and rotation to the shared PDF toolkit"
kind: feat
status: review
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

YamPdf already handles file-backed and in-memory merge, contiguous split, inspection, imposition, and signing. A user assembling a report still cannot select, reorder, and rotate specific original pages into a single output through the shared contract. The PDFtk Server manual documents ordered page selection, rotation, collation, stamping and form filling. Start with its `cat` workflows because the shared native page import and geometry code can support them without a PDFtk runtime dependency. Evaluate interleaving scanned fronts and backs (`shuffle`), overlays and AcroForm filling separately once page arrangement is available. Reference: https://www.pdflabs.com/docs/pdftk-man-page/.

## non-goals

- Add a PHP-specific PDF implementation, a second production PDF engine or mandatory command-line dependency.
- Claim existing digital signatures survive document edits or that imported bookmarks, interactive forms, tagged structure and named links are preserved unless proven separately.
- Implement stamping, form filling, redaction, encryption or OCR in this slice. These need independent file-fidelity and policy proofs before exposing cross-language contracts.
- Publish any package or binary.

## slices

- global_gate: none

### S1 — Select and rotate pages in a native PDF-only operation
- **Status**: pending
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/pdf/pdf_service/bulk_merge_service.rs`, `product/yampdf/core/src/transport/bulk_merge_request.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `new:product/yampdf/core/tests/page_arrangement_spec.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`
- **Gate**: e2e
- **Decisions**: Accept ordered ranges over several local PDF sources, one-based inclusive page positions with reverse, parity and optional clockwise quarter-turns, and cached exact duplicate input paths. Reuse shared page-range, native parser, page reachability, graph budgets and flat page-tree helpers. Parse one full source at a time and retain only selected reachable closures. Repeated selections receive distinct page dictionaries. Refuse tagged structure by default; only the explicit discardTaggedStructure option can remove accessibility tag metadata. Continue refusing unsupported form, outline, annotation, action and signature semantics.
- acceptance:
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test worker_contract_spec -- --test-threads=1` verifies local page selection, source order, geometry, resources, rotation, repeated and invalid selections, bounded native execution, and opt-in refusal or stripping of document tags."
  - "`qpdf --check` validates an ordered synthetic output and an opt-in arrangement of an actual tagged YamPdf-rendered document. Compare its MediaBox and prove tags are retained by default through refusal."
  - "`cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test merge_geometry_spec --test merge_binary_spec --test merge_binary_performance_spec -- --test-threads=1` and `bun run validate` preserve existing merge and split contracts."
- ledger: {"activeMs":39531,"agent":"gpt-6.2-sol","at":"2026-12-11T21:25:26.531Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e82ef2ac-S1/select-and-rotate-ordered-pdf-pages","wallMs":39531}
- shipped-in: `28f36adc513d`

### S2 — Expose the operation through supported SDKs and the capability catalog
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `libs/capabilities/capability-compiler.service.ts`, `libs/capabilities/capability.model.ts`, `product/yampdf/bindings/php/capability.json`, `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/python/capability.json`, `product/yampdf/bindings/python/src/yampdf/__init__.py`, `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/ts/capability.json`, `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `product/yampdf/core/contract/capabilities.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Use the existing framed worker path from TypeScript, Python and PHP. Keep one operation transport declaration in the core capability registry and enforce it in the compiler and schema so local HTTP does not advertise an operation that needs filesystem paths. Verify ordered native geometry and typed input errors on each SDK, and keep the npm declaration portable to TypeScript 3.8. Go, .NET and Java support follows independently certified packaging.
- acceptance:
  - "`bun run test:worker` verifies the same ordered geometry and typed input errors in the supported public SDKs through the shared native worker."
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts` verifies the canonical server-only mapping and `bun run validate` verifies catalog and example generation."
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @f8a3d4b
- ledger: {"activeMs":35034,"agent":"gpt-6.2-sol","at":"2026-12-11T21:39:30.034Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-e82ef2ac-S2/expose-portable-page-arrangement-sdk-functions","wallMs":35034}
- shipped-in: `f8a3d4b0cb59`

## acceptance

- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test page_arrangement_spec --test worker_contract_spec -- --test-threads=1` verifies local page selection, source order, geometry, resources, rotation, repeated and invalid selections, bounded native execution, and opt-in refusal or stripping of document tags.
- `qpdf --check` validates an ordered synthetic output and an opt-in arrangement of an actual tagged YamPdf-rendered document. Compare its MediaBox and prove tags are retained by default through refusal.
- `cargo test --locked --release --manifest-path product/yampdf/core/Cargo.toml --test merge_geometry_spec --test merge_binary_spec --test merge_binary_performance_spec -- --test-threads=1` and `bun run validate` preserve existing merge and split contracts.
- `bun run test:worker` verifies the same ordered geometry and typed input errors in the supported public SDKs through the shared native worker.
- `bun run validate` verifies catalog and example generation without duplicating implementation logic.
