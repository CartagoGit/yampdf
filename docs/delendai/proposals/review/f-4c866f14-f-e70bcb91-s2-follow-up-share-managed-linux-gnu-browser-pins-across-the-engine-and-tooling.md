---
id: f-4c866f14
title: "f-e70bcb91 S2 follow-up: Share managed Linux GNU browser pins across the engine and tooling"
kind: feat
status: review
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
- **Status**: review
- **Files**: `.github/workflows/nightly.yml`, `.github/workflows/pr.yml`, `.github/workflows/release.yml`, `docs/engine-management.md`, `new:product/yampdf/core/build.rs`, `new:product/yampdf/core/src/engine/engine_toolchain.rs`, `new:product/yampdf/core/toolchain/chrome-headless-shell.json`, `new:libs/native/chrome-toolchain.helper.ts`, `new:tools/scripts/rust/chrome-toolchain.spec.ts`, `product/yampdf/bindings/php/tests/contract.php`, `product/yampdf/bindings/python/tests/test_contract.py`, `product/yampdf/bindings/ts/test/contract.test.ts`, `product/yampdf/bindings/ts/test/native.contract.test.ts`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/src/engine/engine_manager_service.rs`, `product/yampdf/core/src/engine/engine_service.rs`, `product/yampdf/core/src/engine/mod.rs`, `product/yampdf/core/tests/engine_spec.rs`, `product/yampdf/core/tests/engine_status_spec.rs`, `product/yampdf/core/tests/engine_trust_spec.rs`, `product/yampdf/core/tests/worker_engine_trust_spec.rs`, `tools/scripts/bindings/test-bindings.script.ts`, `tools/scripts/package/build-package.script.ts`, `tools/scripts/rust/engine-parity.script.ts`, `tools/scripts/rust/fixtures.script.ts`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: e2e
- **Decisions**: The 2026-12-14 hosted run `49356153453` is scoped evidence for the macOS/Windows offline-worker arrays only; it does not qualify managed-browser execution on those platforms. The support matrix’s `unverified` browser tier remains unchanged.
- acceptance:
  - "`bun run test:fixtures`, `bun run test:worker` and `bun run validate` pass with a provisioned managed x64 engine; record the exact upstream ARM64 archive URL, SHA-256 and executable architecture. The toolchain spec at `tools/scripts/rust/chrome-toolchain.spec.ts` proves target mapping and override precedence; the ARM64 ELF result is recorded separately in `docs/engine-management.md`."
- criterion-evidence: 1 pass tools/scripts/rust/chrome-toolchain.spec.ts @d6ed3bc
- ledger: {"activeMs":919063,"agent":"gpt-5.6-luna","at":"2026-12-14T19:31:41.063Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/f-4c866f14-S1/f-e70bcb91-s2-follow-up-share-managed-linux-gnu","wallMs":4022063}
- shipped-in: `c25ee3387031`
- review-state: in_review
- review-implementer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/rust/chrome-toolchain.spec.ts @d6ed3bc

## acceptance

- `bun run test:fixtures`, `bun run test:worker` and `bun run validate` pass with a provisioned managed x64 engine; record the exact upstream ARM64 archive URL, SHA-256 and executable architecture. The toolchain spec proves target mapping and override precedence, while the ARM64 archive’s SHA-256 and `readelf` result are documented independently; this does not claim local ARM64 execution.
