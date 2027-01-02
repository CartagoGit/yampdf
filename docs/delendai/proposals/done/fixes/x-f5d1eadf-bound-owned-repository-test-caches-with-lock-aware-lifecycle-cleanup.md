---
id: x-f5d1eadf
title: "Bound owned repository test caches with lock-aware lifecycle cleanup"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T13:11:30.673Z
shipped-in:
  - "8dac4dfd2469"
---

# x-f5d1eadf — Bound owned repository test caches with lock-aware lifecycle cleanup

## goal

Prevent repeated all-target verification and generated test fixtures from accumulating unbounded owned cache directories while preserving active work and evidence.

## why

The owner requested mechanical cache cleanup. rust-all-targets shares immutable tracked-input fingerprints under .cache/yampdf/all-targets without retention; runtime caches and unrelated evidence must remain independent.

## non-goals

- No runtime worker/browser/Sass eviction, user cache deletion, or deletion of legacy unmarked directories.
- No canonical delivery or cleanup of actual existing user data by this implementation round.

## slices

- global_gate: none

### S1 — Add deterministic owned repository cache inventory and safe bounded pruning
- **Status**: done
- **Files**: `tools/scripts/cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.script.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `tools/scripts/ci/rust-all-targets.script.ts`, `tools/scripts/ci/rust-all-targets.spec.ts`, `package.json`, `docs/repository-cache-lifecycle.md`
- **Gate**: e2e
- **Decisions**: One service owns exact allowed roots and strict owner markers. Linux flock guards Cargo target usage and pruning with stable lock files outside deletable entries; unknown/foreign/symlink/active entries are preserved. Keep current fingerprint and one recent owned fingerprint, minimum 24h grace before old fingerprints eligible. Generated fixture temp root is separate from evidence and runtime caches; ownership and active process identity protect in-use fixtures, stale abandoned fixtures eligible only after 24h. CLI defaults read-only inventory; --prune explicit, post-Cargo automatically prunes only known stale owned entries. Legacy unmarked targets left for separately authorized root cleanup. Missing kernel lock support preserves shared caches and uses disposable Cargo temp instead. Fixtures only in tests; no actual cache prune during development proof.
- acceptance:
  - "Run `bun test tools/scripts/cache/repository-cache.spec.ts tools/scripts/ci/rust-all-targets.spec.ts`; fixture tests cover old/current/recent/active/foreign/symlink/unknown entries and preserve unrelated evidence/runtime roots."
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun run cache:inventory` read-only and retain classification; do not execute prune on actual existing caches during this round."
- shipped-in: `8dac4dfd2469`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 8dac4dfd2469, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 3/3: (1) In the claimed review worktree, the exact focused command passed 13/13 tests with 77 assertions and 0 failures; coverage includes old/current/recent/active/for… (2) In the claimed review worktree, bun run typecheck exited 0 and bun run validate ended with validate: PASS. (3) In the claimed review worktree, bun run cache:inventory ran read-only and retained the two owned targets; no prune was run. — Independent review of delivery 8dac4dfd2469 in session b37cacf6. All three acceptance criteria verified empirically in the official review worktree; no unmet criteria.

## acceptance

- Run `bun test tools/scripts/cache/repository-cache.spec.ts tools/scripts/ci/rust-all-targets.spec.ts`; fixture tests cover old/current/recent/active/foreign/symlink/unknown entries and preserve unrelated evidence/runtime roots.
- Run `bun run typecheck` and `bun run validate`.
- Run `bun run cache:inventory` read-only and retain classification; do not execute prune on actual existing caches during this round.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":907000,"agent":"gpt-6.1-sol","at":"2026-12-20T13:11:43.545Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-f5d1eadf-all/repository-cache-lifecycle","wallMs":907000}
