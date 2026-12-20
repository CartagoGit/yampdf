---
id: x-48924ebd
title: "Prevent replaceable stress-proof ancestors from admitting recursive cleanup"
kind: fix
status: ready
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T22:18:48.446Z
---

# x-48924ebd — Prevent replaceable stress-proof ancestors from admitting recursive cleanup

## goal

Ensure generated stress-proof artifacts can only be created, finalized and retried beneath trusted non-replaceable directory ancestors.

## why

Independent review of r-8ca11248 found that direct realpath and a private leaf do not prevent another user from swapping an ancestor owned by someone else or writable by other users. Recursive cleanup must remain safe after such path changes.

## non-goals

- No historical blanket deletion, changes to retained proof semantics, or claim of protection against a privileged process or the current account itself.

## slices

- global_gate: none

### S1 — Verify trusted POSIX directory ancestry and recheck before cleanup
- **Status**: pending
- **Files**: `tools/scripts/cache/checkpoint-artifact.service.ts`, `tools/scripts/cache/repository-cache.service.ts`, `tools/scripts/cache/checkpoint-artifact.spec.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `tools/scripts/benchmark/file-merge-stress.service.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: type
- **Decisions**: Reuse repository cache ownership checks. Verify each ancestor root-down is a direct directory owned by the current account or root; reject group/world-writable ancestors unless sticky and trusted, ensuring sticky protection applies to trusted child entries. Validate before creation and before receipt writes or recursive deletion; preserve exact identity and marker validation. Reject writable artifacts and hardlinked marker paths. Keep unavailable ownership proof conservative and preserve all artifacts on failure.
- acceptance:
  - "Run bun test tools/scripts/cache/checkpoint-artifact.spec.ts tools/scripts/cache/repository-cache.spec.ts tools/scripts/benchmark/tests/runner.spec.ts; prove creation rejects writable nonsticky and linked/foreign ancestors, sticky trusted ancestors are allowed, and changed ancestor prevents cleanup and preserves foreign content."
  - "Run `bun run typecheck` and `bun run validate`. Execute actual lightweight 10-page stress with independent oracle and compact receipt when toolbox resource slot is clear."

## acceptance

- Run bun test tools/scripts/cache/checkpoint-artifact.spec.ts tools/scripts/cache/repository-cache.spec.ts tools/scripts/benchmark/tests/runner.spec.ts; prove creation rejects writable nonsticky and linked/foreign ancestors, sticky trusted ancestors are allowed, and changed ancestor prevents cleanup and preserves foreign content.
- Run `bun run typecheck` and `bun run validate`. Execute actual lightweight 10-page stress with independent oracle and compact receipt when toolbox resource slot is clear.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T22:18:58.965Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-48924ebd-all/stress-proof-ancestor-safety"}
