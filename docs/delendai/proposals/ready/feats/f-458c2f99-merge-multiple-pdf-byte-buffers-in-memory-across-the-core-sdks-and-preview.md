---
id: f-458c2f99
title: "Merge multiple PDF byte buffers in memory across the core, SDKs and preview"
kind: feat
status: ready
type: proposal
track: pdf
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T19:20:36.795Z
---

# f-458c2f99 — Merge multiple PDF byte buffers in memory across the core, SDKs and preview

## goal

Add a bounded, temp-free binary multi-PDF merge path across the Rust core, worker transport, TypeScript, Python, PHP and preview while preserving source order, mixed encodings and versions, valid geometry/resources, stable diagnostics, backward compatibility for path merge and the current editor state.

## why

The core already owns an in-process byte merge, but every public SDK and worker-facing operation currently requires PDF paths. That forces callers, services and the preview to write temporary files before merging bytes they already hold. It also leaves the loopback preview unable to offer a truthful multi-file merge without mutating the HTML document editor. Owner feedback requires binary values native to each host language, safe base64 transport, strict malformed/encryption diagnostics, a bounded merge graph and an ordered preview upload/drop workflow. The implementation must expose one byte path without changing merge(paths), duplicating PDF parsing in language adapters or inventing a browser SDK.

## non-goals

- Do not remove, rename or narrow the existing path-based merge API in the worker, TypeScript, Python or PHP.
- Do not accept browser Blob or File as a TypeScript SDK input. The preview may read browser File/Blob values locally and pass bytes to the existing server-side TypeScript binding.
- Do not add a filesystem staging fallback, temporary PDF files, a resident merge daemon, remote upload, telemetry or a cloud service.
- Do not decrypt encrypted PDFs, repair malformed documents silently or coerce an invalid source into a partial output.
- Do not implement a second PDF parser in TypeScript, Python, PHP or the preview; the Rust/lopdf graph remains the only PDF merge implementation.
- Do not hand-edit generated component changelogs or release versions. The Release Engine will capture the public API addition when a release is planned.

## slices

- global_gate: e2e

### S1 — Harden the in-memory PDF object graph merge
- **Status**: pending
- **Files**: `core/src/pdf/pdf_service.rs`, `new:core/tests/merge_binary_spec.rs`, `core/tests/merge_geometry_spec.rs`, `core/tests/pdf_parity_spec.rs`
- **Gate**: e2e
- **Decisions**: One Rust byte primitive owns merge semantics for path and binary callers. Each PDF is decoded once, every source object is imported once, every indirect reference is remapped once, inherited page geometry/resources are materialized once and source/page order remains exact. Supported input versions and encodings, including mixed Flate and DCT streams, remain valid objects; the output version is never lower than the highest input version it needs. Malformed inputs and encrypted inputs fail as PDF_INVALID with a stable input index, and the function returns no partial PDF. No path, filesystem, rendering engine or temporary directory is consulted by the byte primitive.
- acceptance:
  - "`cd core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves in-memory inputs from mixed PDF 1.4 and 1.7 fixtures, Flate and DCT image streams, mixed page boxes, inherited resources and mixed page counts merge in exact source/page order into a loadable output with valid references and effective geometry."
  - "`cd core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves truncated, non-PDF and encrypted input fail with PDF_INVALID plus the exact zero-based input index, return no PDF and make no temporary-file syscall."
  - "`cd core && cargo test --release --test merge_geometry_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and proves the binary merge path preserves the existing path merge's page boxes, rotations, UserUnit, CropBox, resources and qpdf-parity behavior."
  - "`cd core && cargo test --release -- --test-threads=1` exits 0."

### S2 — Add bounded base64 byte inputs to the worker contract
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `core/contract/job.schema.json`, `core/src/contract/job_contract.rs`, `core/src/transport/worker_service.rs`, `core/tests/job_contract_spec.rs`, `core/tests/worker_contract_spec.rs`, `core/tests/worker_types_spec.rs`
- **Gate**: e2e
- **Decisions**: The v0 merge job keeps inputs for paths and adds a mutually exclusive inputsBase64 array for decoded PDF bytes. The same bounded binary decode helper supports an inspect job's bytesBase64 so the preview can inspect the merged bytes without staging a PDF. Limits are 64 inputs, 32 MiB per decoded PDF, 128 MiB aggregate decoded input and 192 MiB total UTF-8 worker request. The worker reads a bounded line, validates strict standard base64 and all sizes before decoding, then calls the S1 primitive directly. Invalid shape/base64/empty list/limit is INVALID_INPUT; malformed or encrypted decoded PDF remains PDF_INVALID. Resource paths in diagnostics are not included for byte inputs. Nothing is written to disk.
- acceptance:
  - "`cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves merge with inputsBase64 produces the same page geometry/order and PDF object validity as merge with inputs paths, without invoking the filesystem path reader for the byte request."
  - "`cd core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and proves zero inputs, mixed inputs and inputsBase64, a wrong item type, invalid base64, 65 inputs, a 32 MiB-plus item and a 128 MiB-plus aggregate fail with INVALID_INPUT and name the bounded field."
  - "`cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves inspect bytesBase64 reports page boxes and encryption metadata without a temporary PDF, and malformed/encrypted bytes fail with PDF_INVALID."
  - "`bun tools/scripts/validate/validate.script.ts` exits 0 and validates the schema's mutually exclusive path and binary forms plus the documented limits."

### S3 — Expose TypeScript mergeBytes for Buffer, Uint8Array and ArrayBuffer
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `bindings/ts/src/index.ts`, `bindings/ts/src/client.service.ts`, `bindings/ts/test/contract.test.ts`, `bindings/ts/README.md`
- **Gate**: e2e
- **Decisions**: Add mergeBytes(inputs, options) with the only accepted host values Buffer, Uint8Array and ArrayBuffer. Each input is copied into owned transport bytes before base64 encoding so a caller cannot mutate an in-flight request, and the binding mirrors the worker limits before spawning. The existing merge(string[], options) signature and implementation remain source- and behavior-compatible. Blob, File, SharedArrayBuffer and ArrayBufferView types not named by the API are rejected; no browser-native SDK is claimed.
- acceptance:
  - "`bun test bindings/ts/test/contract.test.ts --bail` exits 0 and proves Buffer, Uint8Array and ArrayBuffer inputs produce the same page order and geometry as path merge, while merge(paths) remains byte-compatible for the existing fixtures."
  - "`bun test bindings/ts/test/contract.test.ts --bail` exits 0 and proves Blob/File-like objects, non-view arrays, detached buffers and over-limit byte inputs fail as INVALID_INPUT before worker start with no output PDF."
  - "`bun test bindings/ts --bail` exits 0 and all existing TypeScript binding tests pass with the native worker only."
  - "`bunx tsc --noEmit` exits 0 and the README documents the exact binary types and the absence of a browser SDK."

### S4 — Expose Python merge_bytes for bytes and bytearray
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `bindings/python/src/yampdf/client.py`, `bindings/python/src/yampdf/__init__.py`, `bindings/python/tests/test_contract.py`, `new:bindings/python/README.md`
- **Gate**: e2e
- **Decisions**: Add merge_bytes(inputs, options) for bytes and bytearray only; bytearray values are copied into immutable bytes before validation and base64 encoding. merge(paths) retains its signature and behavior. The binding applies the same count and byte ceilings as the worker before starting a subprocess, while the worker remains authoritative for base64 and PDF validity. Python reports YamPdfError with the same code, operation and indexed PDF diagnostic as the other bindings.
- acceptance:
  - "`python3 -m unittest discover -s bindings/python/tests -p 'test_contract.py'` exits 0 and proves bytes and bytearray inputs merge in order with the same geometry as path merge and no output file is required."
  - "`python3 -m unittest discover -s bindings/python/tests -p 'test_contract.py'` exits 0 and proves memoryview, list[int], str, malformed PDF and encrypted PDF cases receive the stable documented code rather than a raw Python exception."
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing Python package and import contract remain green."

### S5 — Expose PHP mergeBytes for binary strings
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `bindings/php/src/functions.php`, `bindings/php/tests/contract.php`, `new:bindings/php/README.md`
- **Gate**: e2e
- **Decisions**: Add YamPdf\mergeBytes(array inputs, Client|null client) for PHP binary strings; embedded NUL and arbitrary bytes are preserved through strict base64. Existing merge(array paths, Client|null client) stays unchanged. The PHP binding preflights count and aggregate byte limits with byte lengths, never string character lengths, and maps worker diagnostics into YamPdfException without hiding input order or index.
- acceptance:
  - "`php bindings/php/tests/contract.php` exits 0 and proves binary strings containing NUL merge in exact order with the same geometry as path merge and no temporary PDF is created."
  - "`php bindings/php/tests/contract.php` exits 0 and proves non-string, malformed, encrypted and over-limit values fail with the stable YamPdfException code and indexed message."
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing PHP package, package root and path merge checks remain green."

### S6 — Publish a bounded in-memory merge session from the preview server
- **Status**: pending
- **DependsOn**: [S3]
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/tests/merge-session.spec.ts`
- **Gate**: e2e
- **Decisions**: POST /api/merge accepts bounded ordered base64 PDF buffers from the preview client, decodes only through the TypeScript mergeBytes path and inspects the result through the worker's bounded bytesBase64 inspect path. It never writes a PDF temporary. Successful merge atomically replaces the delivered session PDF, inspect data and exact generation metadata with sourceKind merge and no neutral editor job; the editor draft and any previously published document source snapshot are untouched. A failure returns the stable diagnostic and leaves the previous PDF/session byte-identical. Origin/Host guarding and the same request ceilings apply before merge work starts.
- acceptance:
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves ordered mixed-size binary inputs publish one /api/pdf response whose bytes equal the server merge response and whose page count/boxes equal the inputs in order."
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves the endpoint, merge binding and final inspect succeed with an unwritable/nonexistent TMPDIR and leave no PDF files under the repository cache or system temp."
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves malformed, encrypted, invalid-origin and over-limit requests preserve the previous PDF bytes, page metadata and editor-neutral session job while returning the stable diagnostic."
  - "`bunx tsc --noEmit` exits 0."

### S7 — Add accessible ordered multi-PDF upload and drop to the preview
- **Status**: pending
- **DependsOn**: [S6]
- **Files**: `new:apps/preview/src/client/pdf-merge.model.ts`, `new:apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/app.ui.tsx`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/styles/style.scss`, `new:apps/preview/tests/merge-ui.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: A viewer-level dialog accepts multiple browser File objects through picker or drop, copies each arrayBuffer into an owned Uint8Array, asks PDF.js for an exact page count, and displays stable ordered filename/page-count rows. Reorder uses accessible icon buttons, removal is explicit, duplicate sources are allowed and order is never inferred from filenames. Browser File/Blob conversion stays inside this model and never changes the SDK type. Merge encodes bytes in bounded chunks, posts /api/merge, swaps only the final PDF viewer/session after success and leaves DocumentState's HTML/styles/data/options/template identity/fingerprint and its document Summary publication unchanged. Every new label and error is English/Spanish and every brand/light/dark state has keyboard focus, reduced-motion and mobile coverage.
- acceptance:
  - "`bun test apps/preview/tests/merge-ui.spec.ts --bail` exits 0 and proves picker plus drop accept an ordered set of PDFs, show exact page counts, reorder, remove and duplicate rows deterministically, and reject non-PDF/encrypted/malformed/over-limit files before posting merge."
  - "`bun test apps/preview/tests/merge-ui.spec.ts --bail` exits 0 and proves one successful merge replaces /api/pdf and the viewer with one ordered final PDF while the editor fingerprint, draft inputs, template identity, data/options and previous document Summary publication remain unchanged."
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900 and 390 by 844 in brand, light and dark themes and proves drop target, row actions, dialog controls, focus, translated state and page counts do not overlap or clip."
  - "`bun test apps/preview/tests/merge-ui.spec.ts --bail` exits 0 and proves a failed upload/merge leaves the visible PDF, Summary and all editor state byte/state-identical."

### S8 — Prove cross-language parity, graph-linear performance and document the binary API
- **Status**: pending
- **DependsOn**: [S1, S3, S4, S5, S6, S7]
- **Files**: `new:core/tests/merge_binary_performance_spec.rs`, `new:apps/preview/tests/merge-performance.spec.ts`, `docs/planning/03-api-contract.md`, `docs/planning/07-preview.md`, `docs/quality.md`, `core/README.md`, `bindings/README.md`
- **Gate**: e2e
- **Decisions**: The final evidence compares the same mixed fixture bytes in all three bindings and the worker/path API. Instrumentation records decoded documents, imported objects and output bytes; doubling an already decoded object graph may not produce more than a proportional parse/remap count or a superlinear object-copy count. Wall-clock evidence is recorded as a machine-specific measurement, not an API promise. Preview measurement covers local File read, base64 conversion, merge, inspect, publication and first nonblank canvas, and documentation explains the host-specific byte types plus the explicit preview-only File conversion. Compatibility docs state that merge(paths) remains stable and component changelogs/versions stay release-engine-owned.
- acceptance:
  - "`cd core && cargo test --release --test merge_binary_performance_spec -- --test-threads=1` exits 0 and proves each input is decoded once, each source object is imported and remapped no more than once, and doubling the decoded object graph doubles the recorded object work by no more than 2.05 while preserving exact output order."
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the shared binary fixture produces the same page count, boxes and source order through TypeScript, Python and PHP; each path merge and byte merge result passes the same PDF structure assertions."
  - "`bun test apps/preview/tests/merge-performance.spec.ts --bail` exits 0 and records end-to-end p50 duration, peak client payload bytes and peak retained PDF bytes for 1, 8 and 32 preview files, proves the final PDF is byte-identical to /api/merge, and keeps the browser responsive enough to show a progress state before first-canvas publication."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0."

## acceptance

- `cd core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves in-memory inputs from mixed PDF 1.4 and 1.7 fixtures, Flate and DCT image streams, mixed page boxes, inherited resources and mixed page counts merge in exact source/page order into a loadable output with valid references and effective geometry.
- `cd core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves truncated, non-PDF and encrypted input fail with PDF_INVALID plus the exact zero-based input index, return no PDF and make no temporary-file syscall.
- `cd core && cargo test --release --test merge_geometry_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and proves the binary merge path preserves the existing path merge's page boxes, rotations, UserUnit, CropBox, resources and qpdf-parity behavior.
- `cd core && cargo test --release -- --test-threads=1` exits 0.
- `cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves merge with inputsBase64 produces the same page geometry/order and PDF object validity as merge with inputs paths, without invoking the filesystem path reader for the byte request.
- `cd core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and proves zero inputs, mixed inputs and inputsBase64, a wrong item type, invalid base64, 65 inputs, a 32 MiB-plus item and a 128 MiB-plus aggregate fail with INVALID_INPUT and name the bounded field.
- `cd core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves inspect bytesBase64 reports page boxes and encryption metadata without a temporary PDF, and malformed/encrypted bytes fail with PDF_INVALID.
- `bun tools/scripts/validate/validate.script.ts` exits 0 and validates the schema's mutually exclusive path and binary forms plus the documented limits.
- `bun test bindings/ts/test/contract.test.ts --bail` exits 0 and proves Buffer, Uint8Array and ArrayBuffer inputs produce the same page order and geometry as path merge, while merge(paths) remains byte-compatible for the existing fixtures.
- `bun test bindings/ts/test/contract.test.ts --bail` exits 0 and proves Blob/File-like objects, non-view arrays, detached buffers and over-limit byte inputs fail as INVALID_INPUT before worker start with no output PDF.
- `bun test bindings/ts --bail` exits 0 and all existing TypeScript binding tests pass with the native worker only.
- `bunx tsc --noEmit` exits 0 and the README documents the exact binary types and the absence of a browser SDK.
- `python3 -m unittest discover -s bindings/python/tests -p 'test_contract.py'` exits 0 and proves bytes and bytearray inputs merge in order with the same geometry as path merge and no output file is required.
- `python3 -m unittest discover -s bindings/python/tests -p 'test_contract.py'` exits 0 and proves memoryview, list[int], str, malformed PDF and encrypted PDF cases receive the stable documented code rather than a raw Python exception.
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing Python package and import contract remain green.
- `php bindings/php/tests/contract.php` exits 0 and proves binary strings containing NUL merge in exact order with the same geometry as path merge and no temporary PDF is created.
- `php bindings/php/tests/contract.php` exits 0 and proves non-string, malformed, encrypted and over-limit values fail with the stable YamPdfException code and indexed message.
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing PHP package, package root and path merge checks remain green.
- `bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves ordered mixed-size binary inputs publish one /api/pdf response whose bytes equal the server merge response and whose page count/boxes equal the inputs in order.
- `bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves the endpoint, merge binding and final inspect succeed with an unwritable/nonexistent TMPDIR and leave no PDF files under the repository cache or system temp.
- `bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves malformed, encrypted, invalid-origin and over-limit requests preserve the previous PDF bytes, page metadata and editor-neutral session job while returning the stable diagnostic.
- `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/merge-ui.spec.ts --bail` exits 0 and proves picker plus drop accept an ordered set of PDFs, show exact page counts, reorder, remove and duplicate rows deterministically, and reject non-PDF/encrypted/malformed/over-limit files before posting merge.
- `bun test apps/preview/tests/merge-ui.spec.ts --bail` exits 0 and proves one successful merge replaces /api/pdf and the viewer with one ordered final PDF while the editor fingerprint, draft inputs, template identity, data/options and previous document Summary publication remain unchanged.
- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at 1440 by 900 and 390 by 844 in brand, light and dark themes and proves drop target, row actions, dialog controls, focus, translated state and page counts do not overlap or clip.
- `bun test apps/preview/tests/merge-ui.spec.ts --bail` exits 0 and proves a failed upload/merge leaves the visible PDF, Summary and all editor state byte/state-identical.
- `cd core && cargo test --release --test merge_binary_performance_spec -- --test-threads=1` exits 0 and proves each input is decoded once, each source object is imported and remapped no more than once, and doubling the decoded object graph doubles the recorded object work by no more than 2.05 while preserving exact output order.
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the shared binary fixture produces the same page count, boxes and source order through TypeScript, Python and PHP; each path merge and byte merge result passes the same PDF structure assertions.
- `bun test apps/preview/tests/merge-performance.spec.ts --bail` exits 0 and records end-to-end p50 duration, peak client payload bytes and peak retained PDF bytes for 1, 8 and 32 preview files, proves the final PDF is byte-identical to /api/merge, and keeps the browser responsive enough to show a progress state before first-canvas publication.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T19:20:40.962Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/f-458c2f99-all/binary-multi-pdf-merge"}
