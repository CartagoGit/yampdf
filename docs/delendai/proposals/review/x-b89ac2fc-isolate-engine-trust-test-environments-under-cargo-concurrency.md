---
id: x-b89ac2fc
title: "Isolate engine-trust test environments under Cargo concurrency"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T08:27:25.678Z
---

# x-b89ac2fc — Isolate engine-trust test environments under Cargo concurrency

## goal

Allow Cargo to run the engine-trust test binary with its ordinary parallel runner without mixing cache identity, pins or verifier state between tests.

## why

On joined bf44e77a, the ordinary engine-trust test run failed four of seven cases. Two asserted another case's YAMPDF_HOME path, with one seeing the tampered fixture and the other seeing the deadline fixture instead of its own cache. The test binary mutates process-global environment variables and currently documents the serial invocation used by CI. This is cross-test contamination evidence, not a production engine failure or a reason to remove the existing real concurrency assertions.

## non-goals

- Keep production provisioning, trust and render code unchanged.
- Keep the CI serial profile and both the test's real concurrent-repair calls and separate lock-process tests.

## slices

- global_gate: none

### S1 — Guard each environment-mutating trust scenario for its full lifetime
- **Status**: review
- **Files**: `product/yampdf/core/tests/engine_trust_spec.rs`
- **Gate**: e2e
- **Decisions**: Reuse the test-only mutex pattern from styles_service_spec and process_guard_spec. Acquire a single scoped guard at each trust scenario entry so all environment setup, assertions, child work and restoration happen under the same test-level lock. Do not lock individual resolver calls or worker threads within an intentional concurrency scenario. Keep environment restoration panic-safe.
- acceptance:
  - "`cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=8` passes twice. Ordinary concurrent scheduling does not share fixture paths, and the internal concurrent repair and child-process ownership assertions still run."
  - "`cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=1` and `bun run validate` pass. Keep the red parallel observation alongside the fixed proof."
- ledger: {"activeMs":527260,"agent":"gpt-6.2-sol","at":"2026-12-12T08:38:50.260Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b89ac2fc-S1/isolate-engine-trust-test-environments-under","wallMs":527260}
- shipped-in: `1edf9e4605a0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=8` passes twice. Ordinary concurrent scheduling does not share fixture paths, and the internal concurrent repair and child-process ownership assertions still run.
- `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=1` and `bun run validate` pass. Keep the red parallel observation alongside the fixed proof.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T08:27:32.771Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b89ac2fc-all/work"}
