---
id: x-3d02c104
title: "Join concurrent trust test callers before restoring their environment"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T08:49:16.769Z
---

# x-3d02c104 — Join concurrent trust test callers before restoring their environment

## goal

Keep both cache repair calls inside their engine trust test environment even when an intermediate observation or a caller fails.

## why

Independent review of x-b89ac2fc found that the concurrent repair test can unwind before joining both detached resolver threads, restoring its process-wide environment while a caller is still running. The original delivery fixes observed contamination on successful runs but still permits contamination after failure.

## non-goals

- Preserve production engine behavior, the existing repair and lock assertions, and the CI test profile.

## slices

- global_gate: none

### S1 — Scope both intentional repair callers to the environment guards
- **Status**: review
- **Files**: `product/yampdf/core/tests/engine_trust_spec.rs`
- **Gate**: e2e
- **Decisions**: Use scoped Rust threads and collect both join outcomes before checking return values. Observations and the bounded test barrier remain inside the scope so panics join both callers before environmental cleanup.
- acceptance:
  - "`cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=8` passes twice. The same suites pass with `--test-threads=1` and preserve both actual repair callers and the once-only purge assertion."
  - "The named `concurrent_invalid_cache_repair_happens_once_under_the_lock` test with a temporary pre-join assertion failure proves both callers stop before their environment is restored. `bun run validate` passes."
- ledger: {"activeMs":58946,"agent":"gpt-6.2-sol","at":"2026-12-12T08:55:08.946Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3d02c104-S1/join-concurrent-trust-test-callers-before","wallMs":58946}
- shipped-in: `da2c06021731`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `cargo test --locked --offline --manifest-path product/yampdf/core/Cargo.toml --test engine_trust_spec --test managed_engine_lock_spec -- --test-threads=8` passes twice. The same suites pass with `--test-threads=1` and preserve both actual repair callers and the once-only purge assertion.
- The named `concurrent_invalid_cache_repair_happens_once_under_the_lock` test with a temporary pre-join assertion failure proves both callers stop before their environment is restored. `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T08:49:22.429Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3d02c104-all/work"}
