---
id: x-12e2974a
title: "Use portable process fixtures in the worker ownership proof"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T17:53:12.984Z
---

# x-12e2974a — Use portable process fixtures in the worker ownership proof

## goal

Prove the worker-parity gate detects a live suite-owned leftover and distinguishes a simultaneous unrelated process on both WSL and hosted Ubuntu.

## why

In GitHub run 48836535098, the worker and all three binding contract suites passed but the synthetic process exited with status 1 before detection. The Ubuntu 26.04 runner uses multicall core utilities, which can reject a copied sleep binary invoked under an engine name.

## non-goals

- Keep the existing candidate detector, ownership marker and failure criteria. Change the repository proof harness only.

## slices

- global_gate: none

### S1 — Use inert child fixtures independent of renamed system core utilities
- **Status**: pending
- **Files**: `tools/scripts/rust/engine-process.helper.ts`, `tools/scripts/rust/engine-process.helper.test.ts`, `tools/scripts/rust/worker-parity.script.ts`
- **Gate**: e2e
- **Decisions**: Construct each fixture in its own temporary directory and keep it alive via its standard input pipe. Reuse the native worker where aggregate parity has built it; keep the standalone proof free of Cargo build requirements. Verify both processes are candidates and only the owned process matches its run marker. Reap only the proof children and retain bounded diagnostics for startup failures.
- acceptance:
  - "`bun test tools/scripts/rust/engine-process.helper.test.ts --bail` verifies the live owned and unrelated fixtures, exact executable identity and marker filtering."
  - "`bun run test:worker` passes the Tier 1 SDK contract tests, zero suite-owned leak check and non-vacuous live ownership proof locally. The next exact hosted Ubuntu bindings suite verifies the runner-specific failure is corrected."
  - "`bun run typecheck` and `bun run validate` exit zero."
- ledger: {"activeMs":42463,"agent":"gpt-6.2-sol","at":"2026-12-11T17:58:56.463Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-12e2974a-S1/prove-portable-orphan-fixtures","wallMs":42463}
- shipped-in: `1d7af43f58a2`

### S2 — Clean up partial fixture startup and simplify native process ownership
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/rust/engine-process.helper.ts`, `tools/scripts/rust/engine-process.helper.test.ts`, `product/yampdf/core/src/render/render_service.rs`
- **Gate**: e2e
- **Decisions**: Remove a temporary fixture directory on failed setup. Store and immediately borrow the spawned child through the existing startup guard, and keep transfer of process and profile after the successful CDP handshake.
- acceptance:
  - "`bun test tools/scripts/rust/engine-process.helper.test.ts --bail` proves failed fixture copy leaves no directory and the two live markers remain isolated."
  - "`cargo check --manifest-path product/yampdf/core/Cargo.toml --all-targets --locked` has no warnings from native render startup."
  - "`cargo test --release --manifest-path product/yampdf/core/Cargo.toml --locked --test engine_orphan_spec --test engine_startup_spec --test engine_profile_spec -- --test-threads=1` verifies real engine detection and cleanup when startup fails, under the designated release profile."
  - "`bun run typecheck` and `bun run validate` exit zero."
- review-state: delegated
- follow-up: x-4149df1f

## acceptance

- `bun test tools/scripts/rust/engine-process.helper.test.ts --bail` verifies the live owned and unrelated fixtures, exact executable identity and marker filtering.
- `bun run test:worker` passes the Tier 1 SDK contract tests, zero suite-owned leak check and non-vacuous live ownership proof locally. The next exact hosted Ubuntu bindings suite verifies the runner-specific failure is corrected.
- `bun run typecheck` and `bun run validate` exit zero.
- `bun test tools/scripts/rust/engine-process.helper.test.ts --bail` proves failed fixture copy leaves no directory and the two live markers remain isolated.
- `cargo check --manifest-path product/yampdf/core/Cargo.toml --all-targets --locked` has no warnings from native render startup.
- `cargo test --release --manifest-path product/yampdf/core/Cargo.toml --locked --test engine_orphan_spec --test engine_startup_spec --test engine_profile_spec -- --test-threads=1` verifies real engine detection and cleanup when startup fails, under the designated release profile.
- `bun run typecheck` and `bun run validate` exit zero.
