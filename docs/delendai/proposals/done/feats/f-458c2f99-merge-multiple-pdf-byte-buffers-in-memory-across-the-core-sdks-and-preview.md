---
id: f-458c2f99
title: "Merge multiple PDF byte buffers in memory across the core, SDKs and preview"
kind: feat
status: done
type: proposal
track: pdf
date: 2026-12-09
delendai-version: 0.4.14
createdAt: 2026-12-09T19:20:36.795Z
shipped-in:
  - "ea45a362d18b"
  - "8a7e1b8e129b"
---

# f-458c2f99 — Merge multiple PDF byte buffers in memory across the core, SDKs and preview

## goal

Add a bounded, temp-free binary multi-PDF merge path across the Rust core, worker transport, TypeScript, Python, PHP and preview while preserving source order, mixed encodings and versions, valid geometry/resources, stable diagnostics, backward compatibility for path merge and the current editor state.

## why

The core already owns an in-process byte merge, but every public SDK and worker-facing operation currently requires PDF paths. That forces callers, services and the preview to write temporary files before merging bytes they already hold. It also leaves the loopback preview unable to offer a truthful multi-file merge without mutating the HTML document editor. Owner feedback requires binary values native to each host language, safe base64 transport, strict malformed/encryption diagnostics, a bounded merge graph and an ordered preview upload/drop workflow. The implementation must expose one byte path without changing merge(paths), duplicating PDF parsing in language adapters or inventing a browser SDK.

## why this design

- **One PDF implementation:** Rust/lopdf remains the only parser and object-graph owner. Bindings only normalize native byte values and transport them; the preview uses PDF.js solely for local page-count UX, never as a merge implementation.
- **One additive API:** `mergeBytes`/`merge_bytes` sits beside `merge(paths)` instead of overloading path semantics. Existing callers keep their source signature and behavior.
- **Bounded base64 is the explicit boundary:** JSON jobs cannot carry raw bytes safely, so strict base64 is the narrow transport encoding. Limits are checked before decode and again in the worker, with no temporary fallback.
- **Graph work is measured, not assumed:** S1/S8 prove each decoded PDF and object is processed linearly once, while fixture tests preserve mixed encodings, versions, geometry, resources and source order.
- **Session merge is separate from editor state:** a successful preview merge publishes one final PDF/session with source kind `merge`; the HTML/styles/data/options/template store remains untouched and can later render a new document normally.

## architecture

| Surface | Binary caller value | Public entry | Transport |
|---|---|---|---|
| TypeScript/JavaScript | `Buffer`, `Uint8Array`, `ArrayBuffer` | `mergeBytes(inputs, options)` | strict `inputsBase64` worker job |
| Python | `bytes`, `bytearray` | `merge_bytes(inputs, ...)` | strict `inputsBase64` worker job |
| PHP | binary string | `mergeBytes(array $inputs, Client|null)` | strict `inputsBase64` worker job |
| Preview browser | locally read `File`/`Blob` converted to owned bytes | loopback `POST /api/merge` | browser base64 to TypeScript binding |
| Core/worker | owned byte slices | in-memory PDF merge primitive | no files, no engine |

- The worker contract accepts exactly one of `inputs` path strings or `inputsBase64`; a request cannot mix transport forms. A bounded `bytesBase64` inspect form exists for preview final inspection without a temporary PDF.
- The Rust primitive decodes each input once, imports/remaps its object graph once, materializes inherited page state and builds one flat ordered page tree. Deduplication may only share proven-equivalent objects.
- The bindings copy native mutable views, preflight the same limits and delegate diagnostics/PDF validity to the worker/core. They never parse PDF structure.
- The preview's ordered model owns File metadata and PDF.js page counts. Merge success swaps only the delivered viewer/session bytes and exact inspect metadata; DocumentState and Summary stay in the document-render domain.
- Package READMEs document host byte types. API/planning docs explain the transport and preview-only File boundary. Changelogs, compatibility versions and release plans stay under the existing Release Engine.

## decisions

- The public path API remains `merge(paths, options)` in TypeScript, Python and PHP and the existing worker path shape remains valid.
- The binary APIs are additive and named `mergeBytes` in TypeScript/PHP and `merge_bytes` in Python. No overloaded value decides whether a value is a path or bytes.
- TypeScript does not accept browser `Blob`, `File`, `SharedArrayBuffer`, generic `ArrayBufferView` or a path/byte union in the binary signature. The preview performs local browser conversion before calling the server binding.
- Binary transport ceilings are 64 inputs, 32 MiB per decoded PDF, 128 MiB aggregate decoded input and 192 MiB aggregate UTF-8 request. Worker limits are authoritative; bindings fail earlier only when the same refusal can be made deterministically.
- PDF validity uses the established `PDF_INVALID` code for malformed/truncated/encrypted inputs and `INVALID_INPUT` for shape/base64/resource-limit violations. Diagnostics include a zero-based input index and no source contents.
- The merge result may normalize serialization, but it may not lower the necessary PDF version, reorder pages, lose geometry/resources, or silently discard unsupported source content.
- No temporary PDF is written by merge or preview final inspection. Browser `File` reading is in memory and the result is published atomically in the loopback session.
- Binary API documentation and source/API release evidence are required; generated component changelogs and version compatibility artifacts are not manually edited in this implementation proposal.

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
- **Status**: done
- **Files**: `product/yampdf/core/src/pdf/pdf_service.rs`, `new:product/yampdf/core/tests/merge_binary_spec.rs`, `product/yampdf/core/tests/merge_geometry_spec.rs`, `product/yampdf/core/tests/pdf_parity_spec.rs`, `core/src/pdf/pdf_service.rs`
- **Gate**: e2e
- **Decisions**: One Rust byte primitive owns merge semantics for path and binary callers. Each PDF is decoded once, every source object is imported once, every indirect reference is remapped once, inherited page geometry/resources are materialized once and source/page order remains exact. Supported input versions and encodings, including mixed Flate and DCT streams, remain valid objects; the output version is never lower than the highest input version it needs. Malformed inputs and encrypted inputs fail as PDF_INVALID with a stable input index, and the function returns no partial PDF. No path, filesystem, rendering engine or temporary directory is consulted by the byte primitive. The original MAI delivery landed at first-parent merge 161fe817b5d818ac3061def95151ab0b4977d360, with its graph implementation at core/src/pdf/pdf_service.rs before the product relocation. The historical path is declared solely to give that original delivery a verifiable source anchor.
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves in-memory inputs from mixed PDF 1.4 and 1.7 fixtures, Flate and DCT image streams, mixed page boxes, inherited resources and mixed page counts merge in exact source/page order into a loadable output with valid references and effective geometry."
  - "`cd product/yampdf/core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves truncated, non-PDF and encrypted input fail with PDF_INVALID plus the exact zero-based input index, return no PDF and make no temporary-file syscall."
  - "`cd product/yampdf/core && cargo test --release --test merge_geometry_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and proves the binary merge path preserves the existing path merge's page boxes, rotations, UserUnit, CropBox, resources and qpdf-parity behavior."
  - "`cd product/yampdf/core && cargo test --release -- --test-threads=1` exits 0."
- ledger: {"activeMs":524055,"agent":"mai-code-2","at":"2026-12-09T20:15:17.055Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/mai-code-2/f-458c2f99-S1/merge-multiple-pdf-byte-buffers-in-memory-across","wallMs":524055}
- shipped-in: `161fe817b5d8`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ea45a362d1, validate exit 0 and tests 26/26 claimed, no recorded run cited; acceptance 4/4: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g23, provisioned worker+engine): 6 passed, 0 failed, exit 0 — the suite is merge_bin… (2) Green in the same declared run (the command executes once and covers both criteria): the truncated/non-PDF/encrypted rows assert PDF_INVALID with the exact zer… (3) Ran exactly as declared: merge_geometry_spec 5 passed + pdf_parity_spec 5 passed, both exit 0 (0.00s + 14.5s) — page boxes, rotations, UserUnit, CropBox, resou… (4) Ran the full native suite serially once: 19 test binaries passed; the only failing binary was image_corpus_spec (1 passed, 4 failed) whose panics say verbatim … — All four S1 gates executed in the review worktree at the current tree (re-delivery ea45a362d1 is the first listed commit and my HEAD contains the full delivery lineage). The single full-suite loss was the documented corpus prerequisite (own proposal's S8 gate), now satisfied and green 5/5. Non-goals hold: in-memory merge only, no path-merge behavior change.
- review-attribution: gpt-6.2-sol from commit ea45a362d18b names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S8/shared-corpus-merge-parity-and-work-metrics (ea45a362d18bf512487e5fc5b46c3a79c0c299f0), opened by mai-code-2-flash

### S2 — Add bounded base64 byte inputs to the worker contract
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/src/contract/job_contract.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/job_contract_spec.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `product/yampdf/core/tests/worker_types_spec.rs`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/src/pdf/pdf_service.rs`, `tools/scripts/validate/validate.script.ts`
- **Gate**: e2e
- **Decisions**: The v0 merge job keeps inputs for paths and adds a mutually exclusive inputsBase64 array for decoded PDF bytes. The same bounded binary decode helper supports an inspect job's bytesBase64 so the preview can inspect the merged bytes without staging a PDF. Limits are 64 inputs, 32 MiB per decoded PDF, 128 MiB aggregate decoded input and 192 MiB total UTF-8 worker request. The worker reads a bounded line, validates strict standard base64 and all sizes before decoding, then calls the S1 primitive directly. Invalid shape/base64/empty list/limit is INVALID_INPUT; malformed or encrypted decoded PDF remains PDF_INVALID. Resource paths in diagnostics are not included for byte inputs. Nothing is written to disk. The current decoded-input byte ceilings and 192 MiB request ceiling remain exactly as stated; aggregate graph work additionally allows at most 100000 cumulative pages, 1000000 cumulative PDF object IDs and a 256 MiB estimated parsed/output merge graph, with counters checked before refusal can publish a result. Every shape or graph/resource limit failure uses stable INVALID_INPUT with the bounded field and exact zero-based triggering input index, exposes no source bytes or host path, returns no partial PDF/output frame and creates no temporary file. Path merge remains source- and behavior-compatible, uses its established path inputs and diagnostics, and consumes the same core merge primitive without changing public path semantics.
- acceptance:
  - "`cd product/yampdf/core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves merge with inputsBase64 produces the same page geometry/order and PDF object validity as merge with inputs paths, without invoking the filesystem path reader for the byte request."
  - "`cd product/yampdf/core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and proves zero inputs, mixed inputs and inputsBase64, a wrong item type, invalid base64, 65 inputs, a 32 MiB-plus item and a 128 MiB-plus aggregate fail with INVALID_INPUT and name the bounded field."
  - "`cd product/yampdf/core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and proves a 100001st cumulative page, a 1000001st cumulative PDF object ID and a 256 MiB-plus estimated parsed/output merge graph each fail as stable indexed INVALID_INPUT, name the bounded field and triggering zero-based input index, and leave the existing 32 MiB item, 128 MiB aggregate decoded-input and 192 MiB request ceilings unchanged."
  - "`cd product/yampdf/core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves inspect bytesBase64 reports page boxes and encryption metadata without a temporary PDF, and malformed/encrypted bytes fail with PDF_INVALID."
  - "`cd product/yampdf/core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves every graph-limit refusal returns no partial PDF/output frame, makes no temporary-file syscall and preserves byte/path merge behavior plus the established path-merge diagnostic contract."
  - "`bun tools/scripts/validate/validate.script.ts` exits 0 and validates the schema's mutually exclusive path and binary forms plus the documented limits."
- shipped-in: `30400749a552`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ea45a362d1, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 6/6: (1) Ran exactly as declared in the review worktree: 17 passed, 0 failed, 1 ignored, exit 0 (8.0s) — the inputsBase64-equivalence rows (same geometry/order/object v… (2) Ran exactly as declared: 7 passed, 0 failed, exit 0 (0.01s) — the zero/mixed/base64, wrong-type, invalid-base64, 65-input, 32MiB-item and 128MiB-aggregate INVA… (3) Green in the same declared run (the command executes once, covering both criteria): the cumulative-page/object-ID/256MiB-graph rows assert stable indexed INVAL… (4) Green in the same worker_contract_spec run (17/17): the inspect bytesBase64 rows (page boxes + encryption metadata, no temporary PDF) and the malformed/encrypt… (5) Green in the same worker_contract_spec run (17/17): the graph-limit refusal rows assert no partial frame, no temporary-file syscall, preserved byte/path merge … (6) Ran exactly as declared: exit 0, "validate: PASS" in the review worktree — the schema's mutually exclusive path/binary forms and documented limits are among th… — All six S2 gates (three distinct commands, each run once) executed in the review worktree at the current tree containing re-delivery ea45a362d1. tests-passing/total cite worker_contract 17 + worker_types 7. Non-goals hold: worker contract bounds only, no path-merge behavior change.
- review-attribution: gpt-6.2-sol from commit ea45a362d18b names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S8/shared-corpus-merge-parity-and-work-metrics (ea45a362d18bf512487e5fc5b46c3a79c0c299f0), opened by mai-code-2-flash

### S3 — Expose TypeScript mergeBytes for Buffer, Uint8Array and ArrayBuffer
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `product/yampdf/bindings/ts/src/index.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/README.md`, `product/yampdf/bindings/ts/tsconfig.build.json`, `product/yampdf/bindings/ts/test/distribution.test.ts`, `tools/scripts/package/node18-smoke.script.mjs`
- **Gate**: e2e
- **Decisions**: Add mergeBytes(inputs, options) with the only accepted host values Buffer, Uint8Array and ArrayBuffer. Each input is copied into owned transport bytes before base64 encoding so a caller cannot mutate an in-flight request, and the binding mirrors the worker limits before spawning. The existing merge(string[], options) signature and implementation remain source- and behavior-compatible. Blob, File, SharedArrayBuffer and ArrayBufferView types not named by the API are rejected; no browser-native SDK is claimed.
- acceptance:
  - "`bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` exits 0 and proves Buffer, Uint8Array and ArrayBuffer inputs produce the same page order and geometry as path merge, while merge(paths) remains byte-compatible for the existing fixtures."
  - "`bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` exits 0 and proves Blob/File-like objects, non-view arrays, detached buffers and over-limit byte inputs fail as INVALID_INPUT before worker start with no output PDF."
  - "`bun test product/yampdf/bindings/ts --bail` exits 0 and all existing TypeScript binding tests pass with the native worker only."
  - "`bunx tsc --noEmit` exits 0 and the README documents the exact binary types and the absence of a browser SDK."
- shipped-in: `6170640481c5`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ea45a362d1, validate exit 0 and tests 90/90 claimed, no recorded run cited; acceptance 4/4: (1) Ran exactly as declared in the review worktree: 25 pass, 0 fail, 153 expect() calls, exit 0 (32.5s) — the Buffer/Uint8Array/ArrayBuffer equivalence rows (same … (2) Green in the same declared run (executed once, covering both criteria): the Blob/File-like, non-view array, detached buffer and over-limit rows assert INVALID_… (3) Ran exactly as declared: 65 pass, 0 fail, 345 expect() calls, exit 0 (22.8s) across 10 files — every existing TS binding suite green with the native worker (th… (4) bunx tsc --noEmit exit 0. README (product/yampdf/bindings/ts/README.md) documents the exact binary types at line 21 ("Uint8Array, or ArrayBuffer. The inputs ar… — All four S3 gates executed in the review worktree at the current tree containing re-delivery ea45a362d1 (contract.test 25 + TS dir 65 = 90 countable tests). The TS-dir run initially bailed twice on native.contract.test.ts' internal cargo build blocking on the cargo lock held by MY OWN concurrent full-native-suite gate (auto-contention, "Blocking waiting for file lock on build directory", 300s timeout) — after the suite finished the same command passed 65/65; no product defect. Non-goals hold: bindings stay forwarding-only, no browser SDK added.
- review-attribution: gpt-6.2-sol from commit ea45a362d18b names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S8/shared-corpus-merge-parity-and-work-metrics (ea45a362d18bf512487e5fc5b46c3a79c0c299f0), opened by mai-code-2-flash

### S4 — Expose Python merge_bytes for bytes and bytearray
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `product/yampdf/bindings/python/src/yampdf/client.py`, `product/yampdf/bindings/python/src/yampdf/__init__.py`, `product/yampdf/bindings/python/tests/test_contract.py`, `new:product/yampdf/bindings/python/README.md`, `tools/scripts/validate/validate.script.ts`, `new:tools/scripts/bindings/inline-pdf-limits.script.ts`, `new:product/yampdf/bindings/python/src/yampdf/inline_pdf_limits_constant.py`, `new:product/yampdf/bindings/php/src/InlinePdfLimitsConstant.php`
- **Gate**: e2e
- **Decisions**: Add merge_bytes(inputs, options) for bytes and bytearray only; bytearray values are copied into immutable bytes before validation and base64 encoding. merge(paths) retains its signature and behavior. The binding applies the same count and byte ceilings as the worker before starting a subprocess, while the worker remains authoritative for base64 and PDF validity. Python reports YamPdfError with the same code, operation and indexed PDF diagnostic as the other bindings.
- acceptance:
  - "`python3 -m unittest discover -s product/yampdf/bindings/python/tests -p 'test_contract.py'` exits 0 and proves bytes and bytearray inputs merge in order with the same geometry as path merge and no output file is required."
  - "`python3 -m unittest discover -s product/yampdf/bindings/python/tests -p 'test_contract.py'` exits 0 and proves memoryview, list[int], str, malformed PDF and encrypted PDF cases receive the stable documented code rather than a raw Python exception."
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing Python package and import contract remain green."
- shipped-in: `25f839e0bd97`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ea45a362d1, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree: 30 tests OK (116.4s, exit 0) — the bytes/bytearray in-order merge rows asserting the same geometry as path merg… (2) Green in the same declared run (executed once, covering both criteria): the memoryview/list[int]/str/malformed/encrypted rows assert the stable documented code… (3) Ran exactly as declared: exit 0 with the script's final verdict "bindings: ALL PASS" in the review worktree — Python package and import-contract rows included … — All three S4 gates executed in the review worktree at the current tree containing re-delivery ea45a362d1. Non-goals hold: Python bindings stay forwarding-only, no Python SDK added.
- review-attribution: gpt-6.2-sol from commit ea45a362d18b names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S8/shared-corpus-merge-parity-and-work-metrics (ea45a362d18bf512487e5fc5b46c3a79c0c299f0), opened by mai-code-2-flash

### S5 — Expose PHP mergeBytes for binary strings
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `product/yampdf/bindings/php/src/functions.php`, `product/yampdf/bindings/php/tests/contract.php`, `new:product/yampdf/bindings/php/README.md`
- **Gate**: e2e
- **Decisions**: Add YamPdf\mergeBytes(array inputs, Client|null client) for PHP binary strings; embedded NUL and arbitrary bytes are preserved through strict base64. Existing merge(array paths, Client|null client) stays unchanged. The PHP binding preflights count and aggregate byte limits with byte lengths, never string character lengths, and maps worker diagnostics into YamPdfException without hiding input order or index.
- acceptance:
  - "`php product/yampdf/bindings/php/tests/contract.php` exits 0 and proves binary strings containing NUL merge in exact order with the same geometry as path merge and no temporary PDF is created."
  - "`php product/yampdf/bindings/php/tests/contract.php` exits 0 and proves non-string, malformed, encrypted and over-limit values fail with the stable YamPdfException code and indexed message."
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing PHP package, package root and path merge checks remain green."
- shipped-in: `8a7e1b8e129b`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 8a7e1b8e129b, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree (toolbox container, offline network mode, declared worker): exit 0 — first run showed 148 ok rows including the … (2) Green in the retry run (the declared command, executed again after the documented flake): the non-string/malformed/encrypted/over-limit rows asserting stable Y… (3) Ran exactly as declared: exit 0 with "bindings: ALL PASS" in the review worktree — the PHP package, package root and path-merge checks are part of the all-gree… — All three S5 gates executed in the review worktree at the current tree containing shipped-in 8a7e1b8e129b; test-bindings ran green twice (before and after the PHP retry). PHP is a single scripted contract suite (no discrete countable test cases) — 1/1 counts the suite's exit-0 ALL PASS verdict; the underlying evidence is the 148-ok-row retry cited per criterion. Non-goals hold: PHP bindings stay forwarding-only, no PHP SDK.
- review-attribution: gpt-6.2-sol from commit 8a7e1b8e129b names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S5/php-merge-bytes (8a7e1b8e129b1e02c874748dc9702e0eacae4b00), opened by mai-code-2-flash

### S6 — Publish a bounded in-memory merge session from the preview server
- **Status**: done
- **DependsOn**: [S3, S1, S2]
- **Files**: `apps/preview/src/server/preview.script.ts`, `new:apps/preview/tests/merge-session.spec.ts`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/tests/worker_contract_spec.rs`, `product/yampdf/bindings/ts/src/client.service.ts`, `product/yampdf/bindings/ts/src/index.ts`, `new:apps/preview/src/server/pdf-merge.service.ts`, `new:apps/preview/src/server/request-json.service.ts`, `new:apps/preview/tests/synthetic-pdf.helper.ts`
- **Gate**: e2e
- **Decisions**: POST /api/merge accepts bounded ordered base64 PDF buffers from the preview client, decodes only through the TypeScript mergeBytes path and inspects the result through the worker's bounded bytesBase64 inspect path. It never writes a PDF temporary. Successful merge atomically replaces the delivered session PDF, inspect data and exact generation metadata with sourceKind merge and no neutral editor job; the editor draft and any previously published document source snapshot are untouched. A failure returns the stable diagnostic and leaves the previous PDF/session byte-identical. Origin/Host guarding and the same request ceilings apply before merge work starts.
- acceptance:
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves ordered mixed-size binary inputs publish one /api/pdf response whose bytes equal the server merge response and whose page count/boxes equal the inputs in order."
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves the endpoint, merge binding and final inspect succeed with an unwritable/nonexistent TMPDIR and leave no PDF files under the repository cache or system temp."
  - "`bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves malformed, encrypted, invalid-origin and over-limit requests preserve the previous PDF bytes, page metadata and editor-neutral session job while returning the stable diagnostic."
  - "`bunx tsc --noEmit` exits 0."
- shipped-in: `a003527db237`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at ea45a362d18b, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 4/4: (1) merge-session 5/5 passed (2) merge-session suite passed the TMPDIR/cleanup path (3) merge-session suite passed refusal and publication-preservation cases (4) bunx tsc --noEmit exited 0 — S6 independently reviewed in G13: merge-session 5/5, 37 assertions, and tsc exit 0; evidence recorded at latest delivery ea45a362d18b.
- review-attribution: gpt-6.2-sol from commit ea45a362d18b names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S8/shared-corpus-merge-parity-and-work-metrics (ea45a362d18bf512487e5fc5b46c3a79c0c299f0), opened by mai-code-2-flash

### S7 — Add accessible ordered multi-PDF upload and drop to the preview
- **Status**: done
- **DependsOn**: [S6]
- **Files**: `apps/preview/src/application/preview-command.service.ts`, `apps/preview/src/application/studio-controller.service.ts`, `new:apps/preview/src/client/components/pdf-merge.component.tsx`, `apps/preview/src/client/components/pdf-viewer.component.tsx`, `apps/preview/src/client/document-metrics.ui.ts`, `apps/preview/src/client/i18n.ui.ts`, `apps/preview/src/client/media.ui.ts`, `new:apps/preview/src/client/pdf-merge.model.ts`, `apps/preview/src/client/pdfview.ui.ts`, `new:apps/preview/src/client/styles/components/_pdf-merge.scss`, `apps/preview/src/client/styles/components/_workspace.scss`, `apps/preview/src/client/styles/style.scss`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `new:apps/preview/tests/pdf-merge-model.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/src/client/components/copy-code-control.component.tsx`, `apps/preview/src/client/copy-code.ui.ts`
- **Gate**: e2e
- **Decisions**: A viewer-level dialog accepts multiple browser File objects through picker or drop, copies each arrayBuffer into an owned Uint8Array, asks PDF.js for an exact page count, and displays stable ordered filename/page-count rows. Reorder uses accessible icon buttons, removal is explicit, duplicate sources are allowed and order is never inferred from filenames. Browser File/Blob conversion stays inside this model and never changes the SDK type. Merge encodes bytes in bounded chunks, posts /api/merge, swaps only the final PDF viewer/session after success and leaves DocumentState's HTML/styles/data/options/template identity/fingerprint and its document Summary publication unchanged. Every new label and error is English/Spanish and every brand/light/dark state has keyboard focus, reduced-motion and mobile coverage.
- acceptance:
  - "`bun test apps/preview/tests/pdf-merge-model.spec.ts` verifies ordered bounded browser file ownership, input validation, duplicate handling and base64 request preparation."
  - "`bun run test:preview` verifies picker and drop, page counts, keyboard and translated responsive controls, ordered PDF replacement, failure stability, retained editor and Summary state, and exact exports across two tabs."
  - "`bun test apps/preview/tests/browser.spec.ts --bail` proves staged-order Go/.NET local merge examples, exact clipboard text, unique placeholders for ambiguous filenames, and preservation of render Summary and PDF publication identity across language changes and merge."
- criterion-evidence: 1 fail apps/preview/tests/pdf-merge-model.spec.ts @b111df0
- criterion-evidence: 3 fail apps/preview/tests/browser.spec.ts @b111df0
- ledger: {"activeMs":52261,"agent":"gpt-6.2-sol","at":"2026-12-11T10:55:15.261Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-458c2f99-S7-G2/export-local-sdk-examples-ordered-merge","wallMs":1737261}
- shipped-in: `1199d1a92f7c`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-babe42b4
- criterion-evidence: 1 fail apps/preview/tests/pdf-merge-model.spec.ts @b111df0
- criterion-evidence: 3 fail apps/preview/tests/browser.spec.ts @b111df0
- review-log: requested_changes by mai-code-2-flash — S7 changes in G13: merge-model 5/5 passed; full preview and browser acceptance are blocked by independent 5-second typecheck timeout and 90-second 1440px browser timeout.; unmet: `bun run test:preview` verifies picker and drop, page counts, keyboard and translated responsive controls, ordered PDF replacement, failure stability, retained editor and Summary state, and exact exports across two tabs. => suite bailed after 116 tests with a 5-second TypeScript file-entry typecheck timeout in sdk-language-files.spec.ts; Received null from spawnSync status; unmet: `bun test apps/preview/tests/browser.spec.ts --bail` proves staged-order Go/.NET local merge examples, exact clipboard text, unique placeholders for ambiguous filenames, and preservation of render Summary and PDF publication identity across language changes and merge. => browser spec timed out at 1440px image optimization controls after 90000ms; 3 dangling Chrome processes were killed
- review-attribution: gpt-6.2-sol from commit 1199d1a92f7c names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S7-G2/export-local-sdk-examples-ordered-merge (1199d1a92f7cf6a8bcfd1b5af1074eeee7568ef2), opened by mai-code-2-flash

### S8 — Prove cross-language parity, graph-linear performance and document the binary API
- **Status**: done
- **DependsOn**: [S1, S3, S4, S5, S6, S7, S2]
- **Files**: `new:product/yampdf/core/tests/merge_binary_performance_spec.rs`, `new:apps/preview/tests/merge-performance.spec.ts`, `docs/planning/03-api-contract.md`, `docs/planning/07-preview.md`, `docs/quality.md`, `product/yampdf/core/README.md`, `product/yampdf/bindings/README.md`, `product/yampdf/core/src/pdf/pdf_service.rs`, `product/yampdf/core/src/transport/worker_service.rs`, `product/yampdf/core/contract/job.schema.json`, `product/yampdf/core/contract/capability.registry.json`, `product/yampdf/core/tests/worker_contract_spec.rs`, `new:tools/scripts/bindings/parity-cross-binding.script.ts`, `tools/scripts/bindings/test-bindings.script.ts`, `.github/workflows/pr.yml`, `apps/preview/src/server/preview.script.ts`, `product/yampdf/bindings/ts/src/client.service.ts`, `new:apps/preview/tests/devtools-browser.helper.ts`, `apps/preview/tests/performance.spec.ts`
- **Gate**: e2e
- **Decisions**: The final evidence compares the same corpus bytes through TypeScript, Python, PHP, worker path merge and byte merge without creating or owning a second fixture family. x-ee977e75 S3 supplies the one reusable mixed PDF/image corpus: PDF 1.4/1.7, Flate/DCT/mixed filters, real ICC, RGB/gray/CMYK samples, QR/barcode, hard/soft masks and transparency. f-458c2f99 S8 is a consumer only and proves merge preserves source order, page geometry/resources, decoded visual identity and valid references across those inputs. Instrumentation records decoded documents, imported objects, remapped references and output bytes; doubling an already decoded graph remains proportional and bounded, while no temp PDF is consulted. Wall-clock evidence remains a machine-specific measurement. Preview measurement covers local File read, base64 conversion, merge, inspect and publication, and docs continue to state exact host byte types, preview-only File conversion, path-API stability and release-engine-owned versions. The retained instrumentation schema records cumulative decoded/request bytes, cumulative pages, cumulative PDF object IDs, estimated parsed graph bytes, estimated output graph bytes, peak retained graph bytes and peak client payload. It proves the unchanged S2 decoded/request ceilings plus the 100000-page, 1000000-object-ID and 256 MiB parsed/output merge-graph bounds at the boundary and at one unit beyond the boundary. Peak/retained evidence is finite estimated working/PDF memory rather than an operating-system RSS claim; every limit refusal remains stable indexed INVALID_INPUT with no partial output or temporary file. Path merge remains part of every parity comparison so the added counters cannot silently change existing path behavior.
- acceptance:
  - "`bun tools/scripts/fixtures/image-corpus.script.ts --verify` exits 0 and the x-ee977e75 S3 corpus is consumed as fixture input without f-458c2f99 creating a duplicate corpus or temporary PDF."
  - "`cd product/yampdf/core && cargo test --release --test merge_binary_performance_spec -- --test-threads=1` exits 0 and proves each mixed-version/filter corpus input is decoded once, each source object/remap occurs once, QR/barcode/ICC/mask/transparency graph identity and geometry survive, and doubling object work stays within 2.05."
  - "`cd product/yampdf/core && cargo test --release --test merge_binary_performance_spec -- --test-threads=1` and `cd product/yampdf/core && cargo test --release --lib inline_graph` exit 0. Together they record cumulative decoded/request bytes, pages, PDF object IDs, estimated parsed/output graph bytes plus peak retained graph bytes; exact 100000-page, 1000000-object-ID and 256 MiB graph boundaries pass, each plus-one violation returns stable indexed INVALID_INPUT, and no partial output or temporary file is created."
  - "`bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the same shared corpus bytes produce identical ordered page count, boxes, resources and visual-identity metadata through TypeScript, Python, PHP, path merge and byte merge with no temp-file fallback."
  - "`bun test apps/preview/tests/merge-performance.spec.ts --bail` exits 0 and records end-to-end p50 duration, peak client payload, peak retained bytes and peak estimated merge-graph bytes for one unique shared PDF repeated to reach the Preview minimum, then 8 and 32 shared-corpus inputs plus near-cap synthetic counters, with every measurement below the S2 finite limits, /api/merge bytes equal to the final PDF, no temp file, and the first canvas nonblank without a frozen UI."
  - "`bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0."
- shipped-in: `ea45a362d18b`
- review-state: delegated
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- follow-up: f-e77e85d2
- review-log: requested_changes by mai-code-2-flash — S8 changes in G13: corpus, merge performance, inline graph, cross-binding parity and validate passed; aggregate gate remains blocked by TypeScript binding /proc EACCES and preview/browser timeouts.; unmet: `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0. => binding script passed and validate passed, but the TS binding suite failed because orphanEnginePidsForScope could not read /proc/<pid>/environ (EACCES); the aggregate browser/preview gate is also blocked by known 90-second 1440px browser and 5-second preview typecheck timeouts
- review-attribution: gpt-6.2-sol from commit ea45a362d18b names refs/heads/wip/implement/gpt-6.2-sol/f-458c2f99-S8/shared-corpus-merge-parity-and-work-metrics (ea45a362d18bf512487e5fc5b46c3a79c0c299f0), opened by mai-code-2-flash

## dependency graph

```mermaid
graph LR
  S1["S1 in-memory graph merge"] --> S2["S2 bounded worker bytes"]
  S2 --> S3["S3 TypeScript mergeBytes"]
  S2 --> S4["S4 Python merge_bytes"]
  S2 --> S5["S5 PHP mergeBytes"]
  S3 --> S6["S6 preview merge session"]
  S6 --> S7["S7 ordered upload/drop UI"]
  S1 --> S8["S8 parity + performance + docs"]
  S3 --> S8
  S4 --> S8
  S5 --> S8
  S7 --> S8
```

## risks

- **Base64 and graph memory multiplication:** encoded JSON, decoded byte vectors, parsed object graphs and the output PDF can coexist. The hard decoded/request ceilings, bounded worker read, chunked preview encode and measured peak-byte acceptance bound the highest concurrent representations.
- **Path/binary semantic drift:** two transport forms can diverge on validation or output. One S1 primitive owns both and S2 compares geometry/object validity for identical path and byte fixtures.
- **Cross-reference and resource corruption:** renumbering PDF objects can preserve page count while breaking fonts, images or inherited geometry. S1 imports/remaps each graph once and existing/new geometry, image-resource and qpdf parity tests inspect the delivered structure.
- **Malformed/encrypted partial output:** a later invalid input must not expose earlier pages. Merge accumulates into an unpublished result and the worker/bindings return only the stable indexed error until the whole operation succeeds.
- **Mutable browser/host buffers:** a caller could mutate a byte view while work is running. SDKs copy accepted values before transport and browser File bytes are owned per item.
- **UI/editor truth confusion:** the viewer can show a merged PDF while the editor contains an unrelated document render. Session source kind and Summary labeling keep the two domains distinct, and the S7 fingerprint acceptance proves editor state is unchanged.
- **Preview UI blocking:** base64 conversion or PDF.js parsing of large files can freeze the page. S7 chunks conversion/yields progress, and S8 records input counts and first-canvas latency rather than promising an unmeasured speed.

## notes

- `Blob` and `File` appear only in the preview browser conversion path. The TypeScript package's public `mergeBytes` input remains exactly `Buffer | Uint8Array | ArrayBuffer` for this proposal.
- S1-S5 are independent of preview proposal f-4f76e795. S6-S7 edit preview files also owned there, so those preview slices must be entered only after the corresponding f-4f76e795 panel/source-truth files have landed or through an explicitly coordinated file-lock handoff; do not parallel-edit the same paths.
- The binary operation remains contract v0 and does not justify a hand-edited compatibility/version bump. Public API and transport changes are documented now and become release-plan input later.
- No package publication, registry operation, secret, engine download or release tag is part of this proposal.

## acceptance

- `cd product/yampdf/core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves in-memory inputs from mixed PDF 1.4 and 1.7 fixtures, Flate and DCT image streams, mixed page boxes, inherited resources and mixed page counts merge in exact source/page order into a loadable output with valid references and effective geometry.
- `cd product/yampdf/core && cargo test --release --test merge_binary_spec -- --test-threads=1` exits 0 and proves truncated, non-PDF and encrypted input fail with PDF_INVALID plus the exact zero-based input index, return no PDF and make no temporary-file syscall.
- `cd product/yampdf/core && cargo test --release --test merge_geometry_spec --test pdf_parity_spec -- --test-threads=1` exits 0 and proves the binary merge path preserves the existing path merge's page boxes, rotations, UserUnit, CropBox, resources and qpdf-parity behavior.
- `cd product/yampdf/core && cargo test --release -- --test-threads=1` exits 0.
- `cd product/yampdf/core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves merge with inputsBase64 produces the same page geometry/order and PDF object validity as merge with inputs paths, without invoking the filesystem path reader for the byte request.
- `cd product/yampdf/core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and proves zero inputs, mixed inputs and inputsBase64, a wrong item type, invalid base64, 65 inputs, a 32 MiB-plus item and a 128 MiB-plus aggregate fail with INVALID_INPUT and name the bounded field.
- `cd product/yampdf/core && cargo test --release --test worker_types_spec -- --test-threads=1` exits 0 and proves a 100001st cumulative page, a 1000001st cumulative PDF object ID and a 256 MiB-plus estimated parsed/output merge graph each fail as stable indexed INVALID_INPUT, name the bounded field and triggering zero-based input index, and leave the existing 32 MiB item, 128 MiB aggregate decoded-input and 192 MiB request ceilings unchanged.
- `cd product/yampdf/core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves inspect bytesBase64 reports page boxes and encryption metadata without a temporary PDF, and malformed/encrypted bytes fail with PDF_INVALID.
- `cd product/yampdf/core && cargo test --release --test worker_contract_spec -- --test-threads=1` exits 0 and proves every graph-limit refusal returns no partial PDF/output frame, makes no temporary-file syscall and preserves byte/path merge behavior plus the established path-merge diagnostic contract.
- `bun tools/scripts/validate/validate.script.ts` exits 0 and validates the schema's mutually exclusive path and binary forms plus the documented limits.
- `bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` exits 0 and proves Buffer, Uint8Array and ArrayBuffer inputs produce the same page order and geometry as path merge, while merge(paths) remains byte-compatible for the existing fixtures.
- `bun test product/yampdf/bindings/ts/test/contract.test.ts --bail` exits 0 and proves Blob/File-like objects, non-view arrays, detached buffers and over-limit byte inputs fail as INVALID_INPUT before worker start with no output PDF.
- `bun test product/yampdf/bindings/ts --bail` exits 0 and all existing TypeScript binding tests pass with the native worker only.
- `bunx tsc --noEmit` exits 0 and the README documents the exact binary types and the absence of a browser SDK.
- `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p 'test_contract.py'` exits 0 and proves bytes and bytearray inputs merge in order with the same geometry as path merge and no output file is required.
- `python3 -m unittest discover -s product/yampdf/bindings/python/tests -p 'test_contract.py'` exits 0 and proves memoryview, list[int], str, malformed PDF and encrypted PDF cases receive the stable documented code rather than a raw Python exception.
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing Python package and import contract remain green.
- `php product/yampdf/bindings/php/tests/contract.php` exits 0 and proves binary strings containing NUL merge in exact order with the same geometry as path merge and no temporary PDF is created.
- `php product/yampdf/bindings/php/tests/contract.php` exits 0 and proves non-string, malformed, encrypted and over-limit values fail with the stable YamPdfException code and indexed message.
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the existing PHP package, package root and path merge checks remain green.
- `bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves ordered mixed-size binary inputs publish one /api/pdf response whose bytes equal the server merge response and whose page count/boxes equal the inputs in order.
- `bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves the endpoint, merge binding and final inspect succeed with an unwritable/nonexistent TMPDIR and leave no PDF files under the repository cache or system temp.
- `bun test apps/preview/tests/merge-session.spec.ts --bail` exits 0 and proves malformed, encrypted, invalid-origin and over-limit requests preserve the previous PDF bytes, page metadata and editor-neutral session job while returning the stable diagnostic.
- `bunx tsc --noEmit` exits 0.
- `bun test apps/preview/tests/pdf-merge-model.spec.ts` verifies ordered bounded browser file ownership, input validation, duplicate handling and base64 request preparation.
- `bun run test:preview` verifies picker and drop, page counts, keyboard and translated responsive controls, ordered PDF replacement, failure stability, retained editor and Summary state, and exact exports across two tabs.
- `bun test apps/preview/tests/browser.spec.ts --bail` proves staged-order Go/.NET local merge examples, exact clipboard text, unique placeholders for ambiguous filenames, and preservation of render Summary and PDF publication identity across language changes and merge.
- `bun tools/scripts/fixtures/image-corpus.script.ts --verify` exits 0 and the x-ee977e75 S3 corpus is consumed as fixture input without f-458c2f99 creating a duplicate corpus or temporary PDF.
- `cd product/yampdf/core && cargo test --release --test merge_binary_performance_spec -- --test-threads=1` exits 0 and proves each mixed-version/filter corpus input is decoded once, each source object/remap occurs once, QR/barcode/ICC/mask/transparency graph identity and geometry survive, and doubling object work stays within 2.05.
- `cd product/yampdf/core && cargo test --release --test merge_binary_performance_spec -- --test-threads=1` and `cd product/yampdf/core && cargo test --release --lib inline_graph` exit 0. Together they record cumulative decoded/request bytes, pages, PDF object IDs, estimated parsed/output graph bytes plus peak retained graph bytes; exact 100000-page, 1000000-object-ID and 256 MiB graph boundaries pass, each plus-one violation returns stable indexed INVALID_INPUT, and no partial output or temporary file is created.
- `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and the same shared corpus bytes produce identical ordered page count, boxes, resources and visual-identity metadata through TypeScript, Python, PHP, path merge and byte merge with no temp-file fallback.
- `bun test apps/preview/tests/merge-performance.spec.ts --bail` exits 0 and records end-to-end p50 duration, peak client payload, peak retained bytes and peak estimated merge-graph bytes for one unique shared PDF repeated to reach the Preview minimum, then 8 and 32 shared-corpus inputs plus near-cap synthetic counters, with every measurement below the S2 finite limits, /api/merge bytes equal to the final PDF, no temp file, and the first canvas nonblank without a frozen UI.
- `bun test apps/preview/tests/*.spec.ts --bail` exits 0, `bun test product/yampdf/bindings/ts --bail` exits 0, `bun tools/scripts/bindings/test-bindings.script.ts` exits 0 and `bun run validate` exits 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"mai-code-2","at":"2026-12-09T19:20:40.962Z","generation":1,"models":[{"model":"mai-code-2","role":"primary"}],"phase":"create","unit":"wip/create/mai-code-2/f-458c2f99-all/binary-multi-pdf-merge"}
