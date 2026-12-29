---
id: v-9422a354
title: "Reuse exact local Cargo targets for engine verification"
kind: perf
status: review
type: proposal
track: quality
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:20:51.256Z
---

# v-9422a354 — Reuse exact local Cargo targets for engine verification

## goal

Use the existing keyed local Rust build cache when a release or isolated worktree needs the engine manager binary.

## why

Recording the public native SDK from a clean worktree compiled the engine manager for 76 seconds and created a separate 474 MiB Cargo target. Engine verification bypasses the repository-owned Cargo lifecycle and repeats the work that ordinary builds already key, serialize and prune.

## non-goals

- Changing browser trust, pinning or activation requirements, copying unverified binaries across revisions, or changing the hosted runner cache model.

## slices

- global_gate: none

### S1 — Route the engine helper through locked single-binary Cargo reuse
- **Status**: review
- **Files**: `tools/scripts/engine/fetch-engine.script.ts`, `tools/scripts/rust/cargo-cache.service.ts`, `tools/scripts/rust/cargo-cache.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/rust/cargo-cache.spec.ts` with exact source, incompatible cache identity and failed artifact publication cases."
  - "Run `bun run fetch-engine verify` from two isolated equivalent worktrees, measuring warm command time and owned cache size while preserving activation verification. Run `bun run validate` and `bun run typecheck`."
- shipped-in: `cb5cb0deb4ac`
- ledger: {"activeMs":281858,"agent":"gpt-6.2-sol","at":"2026-12-29T01:14:01.858Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/v-9422a354-S1/reuse-exact-local-cargo-targets-for-engine","wallMs":281858}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/rust/cargo-cache.spec.ts @a6cad9c

## acceptance

- Run `bun test tools/scripts/rust/cargo-cache.spec.ts` with exact source, incompatible cache identity and failed artifact publication cases.
- Run `bun run fetch-engine verify` from two isolated equivalent worktrees, measuring warm command time and owned cache size while preserving activation verification. Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T00:20:59.131Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/v-9422a354-all-G16/reuse-cargo-engine-targets"}
