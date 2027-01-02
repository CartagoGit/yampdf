---
id: x-3e9cc242
title: "Observe owned managed renderer exits through a finite deadline"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T09:23:50.530Z
shipped-in:
  - "3ecc629b048b6c6d09613fd40bb63d76dc0d5177"
---

# x-3e9cc242 — Observe owned managed renderer exits through a finite deadline

## goal

Make the Unix managed-renderer smoke distinguish a lingering live process from a process that finishes exiting just after the render returns.

## why

At exact develop revision 565eb0a6, native-consumer run 48956884893 failed the macOS ARM64 renderer smoke on a single post-render ownership sample containing PID 2334. The earlier exact run 48955820789 passed the same step. No state timeline establishes how long the process stayed live. The Intel macOS job on 565eb0a6 passed the renderer, startup and Preview steps.

## non-goals

- Do not change production browser termination, worker lifecycle, sandboxing or the Windows process-query path.
- Do not signal or otherwise clean up actual renderer processes from the evidence harness or infer macOS support from Linux controls.

## slices

- global_gate: none

### S1 — Bound the scoped post-render observation and retain the result
- **Status**: done
- **Files**: `tools/scripts/package/managed-renderer-smoke.script.ts`, `tools/scripts/rust/engine-process.helper.ts`, `tools/scripts/rust/engine-process.helper.test.ts`
- **Gate**: e2e
- **Decisions**: Retain the initial idle assertion and live scoped detector calibration. After the render, use the existing Unix ownership marker and candidate filters through a two-second monotonic deadline. Bound each native scan by the remaining budget and fail on an unreadable or timed-out observation. Record first and last live PID samples, final sample, elapsed time and sample count. Accept an empty owned sample before the deadline. Fail with the observation if any scoped process remains live at the deadline. Leave real browser processes untouched and keep the Windows path unchanged.
- acceptance:
  - "`bun test tools/scripts/rust/engine-process.helper.test.ts --bail` proves that delayed exit of the owned synthetic fixture is observed and that a live scoped fixture exceeds the finite bound and is reported, with an unrelated fixture excluded. Only the test releases its synthetic children."
  - "`bun run validate` and `bun run typecheck` pass. Archive the real Linux managed-renderer smoke receipt and the exact native-consumer macOS ARM64 result. A persistent owned process or observation failure stays a failure requiring separate diagnosis."
- ledger: {"activeMs":347625,"agent":"gpt-6.2-sol","at":"2026-12-12T09:34:30.625Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3e9cc242-S1/observe-owned-managed-renderer-exits-through-a","wallMs":347625}
- shipped-in: `04bb980c42e1`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2
- review-log: approved by mai-code-2 — verified at 3ecc629b048b, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) 1/1 test passed with 15 assertions; it covered owned leftovers, unrelated-scope exclusion, delayed exit and live-timeout behavior. (2) `bun run validate` and `bun run typecheck` passed; exact run 48958710317 at 3ecc629b uploaded Linux and macOS ARM64 receipts. Linux/macOS render.json both repo… — Verified the delivering merge in the review worktree and downloaded exact Linux x64 and macOS ARM64 artifacts from native-consumer run 48958710317. The synthetic process test passed 1/1, validate and typecheck passed, and both real platform receipts showed no owned orphans.

## acceptance

- `bun test tools/scripts/rust/engine-process.helper.test.ts --bail` proves that delayed exit of the owned synthetic fixture is observed and that a live scoped fixture exceeds the finite bound and is reported, with an unrelated fixture excluded. Only the test releases its synthetic children.
- `bun run validate` and `bun run typecheck` pass. Archive the real Linux managed-renderer smoke receipt and the exact native-consumer macOS ARM64 result. A persistent owned process or observation failure stays a failure requiring separate diagnosis.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T09:23:55.263Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-3e9cc242-all/observe-managed-renderer-exit"}
