---
id: x-6e50b0b4
title: "The document's relative resources resolve against the document's own directory"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-05
delendai-version: 0.4.4
createdAt: 2026-12-05T10:38:39.758Z
last-transition-id: b1e3d2d8-f47d-4937-8856-7f9b1a521ff7
last-correlation-id: b1e3d2d8-f47d-4937-8856-7f9b1a521ff7
last-transition-from: in-progress
last-transition-at: 2026-12-05T10:49:32.942Z
shipped-in:
  - "91a72f5d019813d7ca63452227221f9fc61830da"
---

# x-6e50b0b4 — The document's relative resources resolve against the document's own directory

## goal

The document's relative resources must resolve against the document's own directory, not against the temporary directory the core stages it in.

## why

An independent audit of the render path found that the HTML is read, staged into a temporary directory and navigated there, with no base URL: a relative reference like `<img src="./images/logo.png">` or `<link rel="stylesheet" href="./styles.css">` is then resolved against the TEMPORARY directory, where the assets do not exist. The document's images, stylesheets and fonts silently disappear — for every document that references its own files, which is the normal case. The contract already carries `baseDir` and the code already resolves the INPUT files against it, but the references INSIDE the document are never given that base.

## non-goals

- No change to the contract's field names or the error codes
- No network access policy and no sandbox change
- No change to the engine, the pinned version or its digest
- No new dependency in core/

## slices

- global_gate: none

### S1 — The document's relative resources resolve against the document's own directory
- **Status**: done
- **Files**: `core/src/render/render_service.rs`, `new:core/tests/render_resources_spec.rs`
- **Gate**: type
- **Decisions**: The staged document carries a `<base href>` that points at the ORIGINAL document's directory, injected as the FIRST thing in the document so it governs every relative reference. Chromium resolves a relative URL against the document's own URL — and the staged document's URL is the temporary directory, so `./images/logo.png` looked for the image in the temporary directory and found nothing. The base URL is the document's own directory: the file's parent for `htmlFile`, the declared `baseDir` for an inline document. It is a well-formed file URL with the path percent-encoded, and it is injected before any relative reference so it actually governs the resolution. A document with no known origin gets no base URL: nothing is invented, and the current behaviour is kept. The declared Files name the spec and the source because the file-token resolver truncates a declared path at its `src/` segment, so a declared path naming the source could never resolve.
- acceptance:
  - "`cd core && cargo test --release --test render_resources_spec -- --test-threads=1` exits 0 and the spec proves a relative resource resolves against the DOCUMENT's directory: an HTML file that references a sibling image renders a PDF that CONTAINS that image, and the staged document carries the document's own base URL"
  - "`cd core && cargo test --release --test render_resources_spec -- --test-threads=1` proves the base URL is correct for an inline HTML with a declared base directory, and that a document WITHOUT one keeps the current behaviour (no base URL is injected)"
  - "`cd core && cargo test --release --test render_resources_spec -- --test-threads=1` proves the base URL is a well-formed file URL (percent-encoded) and that the injected tag comes BEFORE any relative reference, so it actually governs the resolution"
  - "`cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)"
- ledger: {"activeMs":28645,"agent":"qwen-4-max","at":"2026-12-05T10:49:32.645Z","generation":1,"models":[{"model":"minimax-m3.1-flash","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/qwen-4-max/x-6e50b0b4-S1/html-base","wallMs":28645}
- shipped-in: `a3ad3d032a53`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 91a72f5d0198, validate exit 0 and tests 100/100 claimed, no recorded run cited; acceptance 4/4: (1) Ran the command: exit 0, 5/5 tests passed; the end-to-end test rendered the sibling 1x1 image into the PDF and the staged HTML declares the source directory as… (2) The same 5/5 passing spec run includes inline-with-baseDir and no-origin tests; the former asserts a file base URL and the latter asserts no base tag. (3) The same 5/5 passing spec run includes the percent-encoding test and asserts the base tag follows the head immediately, before document references. (4) Ran the command: exit 0, 100/100 tests passed across the complete core suite. — Verified the shipped S1 change and both required gates. The targeted resource spec passed 5/5; the full core suite passed 100/100. The diff introduces no dependency, engine, sandbox, contract-field, or error-code changes and stays within the declared files.

## acceptance

- `cd core && cargo test --release --test render_resources_spec -- --test-threads=1` exits 0 and the spec proves a relative resource resolves against the DOCUMENT's directory: an HTML file that references a sibling image renders a PDF that CONTAINS that image, and the staged document carries the document's own base URL
- `cd core && cargo test --release --test render_resources_spec -- --test-threads=1` proves the base URL is correct for an inline HTML with a declared base directory, and that a document WITHOUT one keeps the current behaviour (no base URL is injected)
- `cd core && cargo test --release --test render_resources_spec -- --test-threads=1` proves the base URL is a well-formed file URL (percent-encoded) and that the injected tag comes BEFORE any relative reference, so it actually governs the resolution
- `cd core && cargo test --release -- --test-threads=1` exits 0 (the whole core suite stays green)
