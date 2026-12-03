---
id: f-81721837
title: "S10 Rust core vertical slice: real PDF via C ABI, parity with the TS oracle, FFI measurement"
kind: feat
status: in-progress
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T13:14:57.923Z
last-transition-id: 076cc45d-f9dc-4fd1-b015-60ab334d6ed5
last-correlation-id: 076cc45d-f9dc-4fd1-b015-60ab334d6ed5
last-transition-from: ready
last-transition-at: 2026-12-03T13:38:43.537Z
---

# f-81721837 — S10 Rust core vertical slice: real PDF via C ABI, parity with the TS oracle, FFI measurement

## goal

Build the committed production core in Rust (roadmap S10): neutral contract v0 validation, CDP render session against the pinned headless-shell with the proven lifecycle waits, C ABI shared library + header, parity tests against the provisional TS core on the same neutral fixtures, and recorded FFI-vs-worker measurements. Thin adapters consume it (S2 proves the TS path via bun:ffi).

## why

Owner re-confirmed the original analysis: ONE Rust core + C ABI compiled once per platform with thin per-language adapters is the agreed product architecture. S0-S9 delivered the provisional TS oracle and bindings but the Rust core itself was never built; docs now schedule it as S10-S12 (d-61d83073). This proposal executes the S10 vertical slice with real evidence, not stubs.

## non-goals

- No registry publication
- No removal of the provisional TS core (stays as parity oracle until S11)
- No qpdf/merge/split port in this slice (render vertical path first; PDF ops stay on the proven backend)
- No macOS/Windows claims (Linux x64 only, measured)

## slices

- global_gate: none

### S1 — Rust core vertical slice: contract validation + CDP render session + C ABI + parity tests
- **Status**: review
- **Files**: `new:rust-core/Cargo.toml`, `new:rust-core/src/lib.rs`, `new:rust-core/src/job_contract.rs`, `new:rust-core/src/errors_constant.rs`, `new:rust-core/src/engine_service.rs`, `new:rust-core/src/render_service.rs`, `new:rust-core/src/capi_service.rs`, `new:rust-core/include/yampdf.h`, `new:rust-core/tests/parity_spec.rs`, `new:tools/scripts/rust/build.script.ts`, `new:tools/scripts/rust/parity.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/rust/parity.script.ts` exits 0: cargo builds the cdylib+staticlib, the Rust core renders a real 100x50mm label PDF through the pinned headless-shell via CDP (same lifecycle waits as the TS oracle), qpdf-inspected dimensions match the TS core within 0.2mm, invalid jobs return the same stable error codes through the C ABI, no orphan engine processes remain, and cold/warm render timings Rust-FFI vs TS-worker are recorded to .cache/yampdf/bench/rust-parity.json"
- review-state: in_review
- review-implementer: qwen-4-max

### S2 — TS binding FFI smoke: consume the native core through bun:ffi with worker fallback intact
- **Status**: review
- **Files**: `new:bindings/ts/src/native.client.ts`, `new:bindings/ts/test/native.contract.test.ts`, `bindings/ts/src/index.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test bindings/ts/test/native.contract.test.ts` exits 0: bun:ffi loads the built libyampdf, renders the neutral label fixture through the C ABI to real PDF bytes with correct dimensions, error codes map to YamPdfError, and the existing worker-based contract tests stay green unchanged (fallback preserved)"
- review-state: in_review
- review-implementer: qwen-4-max

## acceptance

- `bun tools/scripts/rust/parity.script.ts` exits 0: cargo builds the cdylib+staticlib, the Rust core renders a real 100x50mm label PDF through the pinned headless-shell via CDP (same lifecycle waits as the TS oracle), qpdf-inspected dimensions match the TS core within 0.2mm, invalid jobs return the same stable error codes through the C ABI, no orphan engine processes remain, and cold/warm render timings Rust-FFI vs TS-worker are recorded to .cache/yampdf/bench/rust-parity.json
- `bun test bindings/ts/test/native.contract.test.ts` exits 0: bun:ffi loads the built libyampdf, renders the neutral label fixture through the C ABI to real PDF bytes with correct dimensions, error codes map to YamPdfError, and the existing worker-based contract tests stay green unchanged (fallback preserved)
