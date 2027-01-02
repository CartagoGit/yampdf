---
id: f-4b4bb126
title: "Add a lazy browser WASM bridge for PDF merge and repeat in Pages"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:28:37.883Z
---

# f-4b4bb126 — Add a lazy browser WASM bridge for PDF merge and repeat in Pages

## goal

Expose an on-demand browser API that merges ordered local PDF bytes and repeats one PDF through the existing Rust browser-WASM core.

## why

The browser-WASM adapter currently exposes inspection only. Pages needs an in-browser bridge for local merge and repeat that preserves the Rust core's PDF behavior without sending document bytes to the optional Preview host or loading an HTML renderer.

## non-goals

- Changing Pages or other Preview UI components, static-studio behavior, or user interaction flows.
- Adding browser HTML rendering, a new PDF engine, remote document transport, package publication, version changes, or a new resident worker.

## slices

- global_gate: none

### S1 — Expose bounded merge and repeat operations through the lazy browser worker
- **Status**: review
- **Files**: `product/yampdf/browser-wasm/Cargo.toml`, `product/yampdf/browser-wasm/build.rs`, `product/yampdf/browser-wasm/src/lib.rs`, `apps/preview/src/browser/inspect.worker.ts`, `new:apps/preview/src/browser/pdf-operations.service.ts`, `new:apps/preview/tests/browser-pdf-operations.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the existing Rust browser-WASM core and emitted classic inspect.worker.js/yampdf.wasm pair. Export createBrowserPdfOperations(assetsUrl: URL) with merge(inputs: readonly Uint8Array[], options) returning Promise<Uint8Array<ArrayBuffer>>, repeat(input: Uint8Array, copies: number, options) returning Promise<Uint8Array<ArrayBuffer>>, and dispose(). The options argument is optional and contains a signal property of type AbortSignal when supplied. Create one classic worker on the first operation, keep it warm for 30 seconds after the last operation, and terminate it on dispose or active cancellation; ignore replies from terminated request ids. Enforce shared inline limits of 32 MiB per input, 128 MiB aggregate, and 64 merge inputs; enforce repeat copies and the core page ceiling at 100000. Cap each result at 128 MiB after core serialization and before copying it to the browser message; return OVERFLOW and drop the serialized buffer when it exceeds this cap. Existing core page and graph limits bound the operation, but this byte-returning bridge cannot promise a hard peak-memory cap during serialization. Map invalid limits to INVALID_INPUT, malformed PDFs to PDF_INVALID, cancellation to CANCELLED, and unavailable worker or WASM startup to ENGINE_UNAVAILABLE. Rust owns every WASM allocation and frees input, output, and descriptor buffers on every return path.
- acceptance:
  - "cargo test --manifest-path product/yampdf/browser-wasm/Cargo.toml --locked proves ordered merge and repeat output against real synthetic PDFs, mixed page geometry, shared limits, invalid-input and PDF errors, output overflow, and allocation cleanup."
  - "cargo build --manifest-path product/yampdf/browser-wasm/Cargo.toml --locked --target wasm32-unknown-unknown builds the browser adapter from the pinned lockfile; libc is scoped to Unix host targets."
  - "bun test apps/preview/tests/browser-pdf-operations.spec.ts checks validation before worker startup, lazy worker creation, emitted asset URL, and owned exact output buffers."
  - "bun run typecheck passes with the exported browser API and error types."
  - "bun run validate passes without modifying UI or static-studio files."
- shipped-in: `5553cdf9d3cf`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- cargo test --manifest-path product/yampdf/browser-wasm/Cargo.toml --locked proves ordered merge and repeat output against real synthetic PDFs, mixed page geometry, shared limits, invalid-input and PDF errors, output overflow, and allocation cleanup.
- cargo build --manifest-path product/yampdf/browser-wasm/Cargo.toml --locked --target wasm32-unknown-unknown builds the browser adapter from the pinned lockfile; libc is scoped to Unix host targets.
- bun test apps/preview/tests/browser-pdf-operations.spec.ts checks validation before worker startup, lazy worker creation, emitted asset URL, and owned exact output buffers.
- bun run typecheck passes with the exported browser API and error types.
- bun run validate passes without modifying UI or static-studio files.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":426000,"agent":"gpt-6-luna","at":"2026-12-30T23:28:45.488Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/f-4b4bb126-all-G2/browser-wasm-pages-merge-repeat","wallMs":2660000}
