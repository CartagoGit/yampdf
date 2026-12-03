---
id: f-81721837
title: "S10 Rust core vertical slice: real PDF via C ABI, parity with the TS oracle, FFI measurement"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-03
delendai-version: 0.4.4
createdAt: 2026-12-03T13:14:57.923Z
last-transition-id: 44c4325d-c702-4bc1-b02f-2dfdfed3e622
last-correlation-id: 44c4325d-c702-4bc1-b02f-2dfdfed3e622
last-transition-from: in-progress
last-transition-at: 2026-12-03T13:41:32.166Z
shipped-in:
  - "d93f66a2571e"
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
- **Status**: done
- **Files**: `rust-core/Cargo.toml`, `rust-core/README.md`, `rust-core/include/yampdf.h`, `rust-core/tests/parity_spec.rs`, `tools/scripts/rust/build.script.ts`, `tools/scripts/rust/parity.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/rust/parity.script.ts` exits 0: cargo builds the cdylib+staticlib, the Rust core renders a real 100x50mm label PDF through the pinned headless-shell via CDP (same lifecycle waits as the TS oracle), qpdf-inspected dimensions match the TS core within 0.2mm, invalid jobs return the same stable error codes through the C ABI, no orphan engine processes remain, and cold/warm render timings Rust-FFI vs TS-worker are recorded to .cache/yampdf/bench/rust-parity.json"
- shipped-in: `d93f66a2571e`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at d93f66a2571e, validate exit 0 and tests 11/11 claimed, no recorded run cited; acceptance 1/1: (1) reproduced independently in review worktree claude-opus-4.5-batch-all-g7: parity.script.ts exit 0, PARITY PASS (11 rust tests: 5 unit + 6 integration via cargo… — independently reproduced in review worktree: real cargo build+tests, real renders via C ABI and TS oracle, qpdf delta 0.000mm, bench json written, zero orphans

### S2 — TS binding FFI smoke: consume the native core through bun:ffi with worker fallback intact
- **Status**: done
- **Files**: `bindings/ts/test/native.contract.test.ts`, `bindings/ts/package.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun test bindings/ts/test/native.contract.test.ts` exits 0: bun:ffi loads the built libyampdf, renders the neutral label fixture through the C ABI to real PDF bytes with correct dimensions, error codes map to YamPdfError, and the existing worker-based contract tests stay green unchanged (fallback preserved)"
- shipped-in: `d93f66a2571e`
- review-state: done
- review-implementer: qwen-4-max
- review-reviewer: claude-opus-4.5
- review-log: approved by claude-opus-4.5 — verified at d93f66a2571e, validate exit 0 and tests 6/6 claimed, no recorded run cited; acceptance 1/1: (1) reproduced independently in review worktree: bun test ./bindings/ts/test/native.contract.test.ts exit 0, 6 pass 0 fail (version from library, real PDF bytes vi… — independently reproduced in review worktree: 6/6 native FFI tests, 120/120 core+bindings green with worker fallback unchanged

## acceptance

- `bun tools/scripts/rust/parity.script.ts` exits 0: cargo builds the cdylib+staticlib, the Rust core renders a real 100x50mm label PDF through the pinned headless-shell via CDP (same lifecycle waits as the TS oracle), qpdf-inspected dimensions match the TS core within 0.2mm, invalid jobs return the same stable error codes through the C ABI, no orphan engine processes remain, and cold/warm render timings Rust-FFI vs TS-worker are recorded to .cache/yampdf/bench/rust-parity.json
- `bun test bindings/ts/test/native.contract.test.ts` exits 0: bun:ffi loads the built libyampdf, renders the neutral label fixture through the C ABI to real PDF bytes with correct dimensions, error codes map to YamPdfError, and the existing worker-based contract tests stay green unchanged (fallback preserved)
