---
id: f-4c866f14
title: "f-e70bcb91 S2 follow-up: Share managed Linux GNU browser pins across the engine and tooling"
kind: feat
status: ready
type: proposal
track: distribution
date: 2026-12-13
follows: f-e70bcb91 S2
---

# f-4c866f14 — f-e70bcb91 S2 follow-up: Share managed Linux GNU browser pins across the engine and tooling

## goal

Meet the criteria mai-code-2-flash found unmet in f-e70bcb91 S2:

- `bun run test:fixtures`, `bun run test:worker` and `bun run validate` pass with a provisioned managed x64 engine; record the exact upstream ARM64 archive URL, SHA-256 and executable architecture.: fixtures 7/7 passed and validate passed, but test:worker failed in the Python binding suite because the native worker/engine overrides were unavailable/invalid and scratch directories were missing

## why

The review of f-e70bcb91 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-e70bcb91: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Share managed Linux GNU browser pins across the engine and tooling
- **Status**: pending
- **Files**: `.github/workflows/nightly.yml`, `.github/workflows/pr.yml`, `.github/workflows/release.yml`, `docs/engine-management.md`, `new:product/yampdf/core/build.rs`, `new:product/yampdf/core/src/engine/engine_toolchain.rs`, `new:product/yampdf/core/toolchain/chrome-headless-shell.json`, `new:tools/scripts/rust/chrome-toolchain.helper.ts`, `new:tools/scripts/rust/chrome-toolchain.spec.ts`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/src/engine/mod.rs`, `product/yampdf/core/tests/engine_spec.rs`, `product/yampdf/core/tests/engine_status_spec.rs`, `product/yampdf/core/tests/engine_trust_spec.rs`, `product/yampdf/core/tests/worker_engine_trust_spec.rs`, `tools/scripts/bindings/test-bindings.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun run test:fixtures`, `bun run test:worker` and `bun run validate` pass with a provisioned managed x64 engine; record the exact upstream ARM64 archive URL, SHA-256 and executable architecture. — proven by tools/scripts/rust/chrome-toolchain.spec.ts"

## acceptance

- `bun run test:fixtures`, `bun run test:worker` and `bun run validate` pass with a provisioned managed x64 engine; record the exact upstream ARM64 archive URL, SHA-256 and executable architecture.
