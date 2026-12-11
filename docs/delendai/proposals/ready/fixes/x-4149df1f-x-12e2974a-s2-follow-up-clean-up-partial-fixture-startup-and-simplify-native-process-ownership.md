---
id: x-4149df1f
title: "x-12e2974a S2 follow-up: Clean up partial fixture startup and simplify native process ownership"
kind: fix
status: ready
type: proposal
track: quality
date: 2026-12-11
follows: x-12e2974a S2
---

# x-4149df1f — x-12e2974a S2 follow-up: Clean up partial fixture startup and simplify native process ownership

## goal

Deliver x-12e2974a S2, which was added while x-12e2974a was in review:

- `bun test tools/scripts/rust/engine-process.helper.test.ts --bail` proves failed fixture copy leaves no directory and the two live markers remain isolated.: S2 was added while x-12e2974a was in review
- `cargo check --manifest-path product/yampdf/core/Cargo.toml --all-targets --locked` has no warnings from native render startup.: S2 was added while x-12e2974a was in review
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --locked --test engine_orphan_spec --test engine_startup_spec --test engine_profile_spec -- --test-threads=1` verifies real engine detection and cleanup when startup fails, under the designated release profile.: S2 was added while x-12e2974a was in review
- `bun run typecheck` and `bun run validate` exit zero.: S2 was added while x-12e2974a was in review

## why

A proposal in review never returns to work: x-12e2974a S2 is delegated here (follow-up), so the rest of x-12e2974a is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-12e2974a: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Clean up partial fixture startup and simplify native process ownership
- **Status**: pending
- **Files**: `tools/scripts/rust/engine-process.helper.ts`, `tools/scripts/rust/engine-process.helper.test.ts`, `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/engine_orphan_spec.rs`, `product/yampdf/core/src/transport/worker_service.rs`
- **Gate**: e2e
- **Decisions**: Clean up partially installed fixtures, attach the actual renderer child with its existing ownership transfer, and verify renderer orphan collection after positive engine readiness from the exact parent. Align the worker startup doc with the shipped standard empty registry and optional Linux operator-configured signing worker.
- acceptance:
  - "`bun test tools/scripts/rust/engine-process.helper.test.ts --bail` proves failed fixture copy leaves no directory and the two live markers remain isolated. — proven by a spec `delendai work deliver` runs"
  - "`cargo check --manifest-path product/yampdf/core/Cargo.toml --all-targets --locked` has no warnings from native render startup. — proven by a spec `delendai work deliver` runs"
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --locked --test engine_orphan_spec --test engine_startup_spec --test engine_profile_spec -- --test-threads=1` verifies real engine detection and cleanup when startup fails, under the designated release profile. — proven by a spec `delendai work deliver` runs"
  - "`bun run typecheck` and `bun run validate` exit zero. — proven by a spec `delendai work deliver` runs"

## acceptance

- `bun test tools/scripts/rust/engine-process.helper.test.ts --bail` proves failed fixture copy leaves no directory and the two live markers remain isolated.
- `cargo check --manifest-path product/yampdf/core/Cargo.toml --all-targets --locked` has no warnings from native render startup.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --locked --test engine_orphan_spec --test engine_startup_spec --test engine_profile_spec -- --test-threads=1` verifies real engine detection and cleanup when startup fails, under the designated release profile.
- `bun run typecheck` and `bun run validate` exit zero.
