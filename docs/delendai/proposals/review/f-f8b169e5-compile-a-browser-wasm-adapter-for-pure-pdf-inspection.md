---
id: f-f8b169e5
title: "Compile a browser WASM adapter for pure PDF inspection"
kind: feat
status: review
type: proposal
track: core
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:51:30.916Z
---

# f-f8b169e5 — Compile a browser WASM adapter for pure PDF inspection

## goal

Add an isolated browser-WASM adapter that calls the existing Rust core PDF inspection operation on in-memory PDF bytes.

## why

Preview Pages can compile a browser-target Rust module only if the pure in-process PDF path is separated from native renderer and TLS dependencies. A minimal inspection adapter can verify that path without changing the shipped SDK, Pages app, workflows, or release ledger.

## non-goals

- Do not change product/yampdf/core or its public API.
- Do not integrate the adapter into apps/docs or apps/preview, or change any workflow, release state, version, or publication.
- Do not add generated WASM binaries or build caches to Git.
- Do not add an HTML/CSS renderer to the browser target.

## slices

- global_gate: none

### S1 — Build and browser-test pure PDF inspection in WASM
- **Status**: review
- **Files**: `new:product/yampdf/browser-wasm/Cargo.toml`, `new:product/yampdf/browser-wasm/Cargo.lock`, `new:product/yampdf/browser-wasm/build.rs`, `new:product/yampdf/browser-wasm/src/lib.rs`, `new:product/yampdf/browser-wasm/src/contract.rs`, `new:product/yampdf/browser-wasm/src/io.rs`, `new:product/yampdf/browser-wasm/src/pdf.rs`, `new:tools/scripts/wasm/browser-inspect.script.ts`
- **Gate**: type
- **Decisions**: Keep the adapter in a new support crate outside the release-managed core path. Import the shared core contract, process guard, save, image-deduplication, and PDF-service modules by path, and expose only in-memory page inspection. The browser test uses the repository-pinned headless shell from the local cache with DNS/network access blocked. It uses the existing one-page synthetic signature fixture and removes all temporary build/test output. No Docs/Preview app integration, workflow, release, or state changes.
- acceptance:
  - "`cargo check --locked --target wasm32-unknown-unknown --manifest-path product/yampdf/browser-wasm/Cargo.toml` compiles a WASM adapter calling the existing `core/src/pdf/pdf_service.rs::inspect` implementation, without the native renderer or TLS dependency graph."
  - "`bun tools/scripts/wasm/browser-inspect.script.ts` runs the built WASM module in the repository-pinned headless browser with network access blocked, inspects the existing one-page synthetic PDF fixture, reports one page, and cleans temporary outputs."
  - "`bun run validate` passes; `git diff --check` passes; the proposal changes no app, workflow, release state, core manifest, or generated binary."
- shipped-in: `4ecc2fc76225`
- ledger: {"activeMs":140826,"agent":"gpt-6-luna","at":"2026-12-29T23:43:15.826Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-f8b169e5-S1-G2/compile-a-browser-wasm-adapter-for-pure-pdf","wallMs":2317826}
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `cargo check --locked --target wasm32-unknown-unknown --manifest-path product/yampdf/browser-wasm/Cargo.toml` compiles a WASM adapter calling the existing `core/src/pdf/pdf_service.rs::inspect` implementation, without the native renderer or TLS dependency graph.
- `bun tools/scripts/wasm/browser-inspect.script.ts` runs the built WASM module in the repository-pinned headless browser with network access blocked, inspects the existing one-page synthetic PDF fixture, reports one page, and cleans temporary outputs.
- `bun run validate` passes; `git diff --check` passes; the proposal changes no app, workflow, release state, core manifest, or generated binary.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-29T22:51:39.849Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-f8b169e5-all-G2/browser-wasm-inspect"}
