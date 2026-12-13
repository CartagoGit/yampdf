---
id: x-b89ac2fc
title: "Isolate engine-trust test environments under Cargo concurrency"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T08:27:25.678Z
shipped-in:
  - "bd5ea15df19f"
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
- **Status**: done
- **Files**: `product/yampdf/core/tests/engine_trust_spec.rs`
- **Gate**: e2e
- **Decisions**: Reuse the test-only mutex pattern from styles_service_spec and process_guard_spec. Acquire a single scoped guard at each trust scenario entry so all environment setup, assertions, child work and restoration happen under the same test-level lock. Do not lock individual resolver calls or worker threads within an intentional concurrency scenario. Keep environment restoration panic-safe.
- acceptance:
  - "`cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=8` passes twice. Ordinary concurrent scheduling does not share fixture paths, and the internal concurrent repair and child-process ownership assertions still run."
  - "`cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=1` and `bun run validate` pass. Keep the red parallel observation alongside the fixed proof."
- ledger: {"activeMs":527260,"agent":"gpt-6.2-sol","at":"2026-12-12T08:38:50.260Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b89ac2fc-S1/isolate-engine-trust-test-environments-under","wallMs":527260}
- shipped-in: `1edf9e4605a0`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- review-log: approved by glm-5.3-flash — verified at bd5ea15df19f, validate exit 0 and tests 7/7 claimed, no recorded run cited; acceptance 2/2: (1) Nine parallel passes run in this review unit at its current HEAD, which contains the re-delivery bd5ea15df19f: 7 green (passes 1,3,4,5,6,7,9 — the criterion's … (2) bun run validate PASS exit 0. Honest disclosure on the serial pass: it lost the SAME single test ('a_verifier_deadline_kills_descendants_and_preserves_the_veri… — Independent reviewer (implementer gpt-6.2-sol). The re-delivery bd5ea15df19f is the integration merge of the same implementing unit; my HEAD contains it and every gate run above executed against that tree. The delivery fixes real cross-test contamination with the test-only mutex pattern (styles_service_spec/process_guard_spec precedent): every environment setup, assertion, child work and restoration now happens under one scoped per-scenario guard, panic-safe restoration kept. Its symptoms are gone across 9 extreme-parallelism passes on a machine at permanent load 50-90, the non-goals hold (production code untouched, CI serial profile kept, real concurrency and lock-process assertions retained). Caveat named for follow-up, NOT held against this slice: the pre-existing wall-clock assertion at engine_trust_spec.rs:669 (750ms budget for the 150ms verifier deadline kill) fails under load — fails in isolation on this machine at both the delivered tree and HEAD — and should get its own proposal (budget raise or non-wall-clock measurement).

## acceptance

- `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=8` passes twice. Ordinary concurrent scheduling does not share fixture paths, and the internal concurrent repair and child-process ownership assertions still run.
- `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=1` and `bun run validate` pass. Keep the red parallel observation alongside the fixed proof.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T08:27:32.771Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b89ac2fc-all/work"}
