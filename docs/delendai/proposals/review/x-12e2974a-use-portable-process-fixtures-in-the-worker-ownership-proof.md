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

## acceptance

- `bun test tools/scripts/rust/engine-process.helper.test.ts --bail` verifies the live owned and unrelated fixtures, exact executable identity and marker filtering.
- `bun run test:worker` passes the Tier 1 SDK contract tests, zero suite-owned leak check and non-vacuous live ownership proof locally. The next exact hosted Ubuntu bindings suite verifies the runner-specific failure is corrected.
- `bun run typecheck` and `bun run validate` exit zero.
