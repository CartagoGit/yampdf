---
id: x-a59dcd19
title: "Bound generated cache storage in release promotion checkouts"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T17:12:59.473Z
shipped-in:
  - "ba972cd2b7626ca4864eb33655f5ef29a017d9f0"
---

# x-a59dcd19 — Bound generated cache storage in release promotion checkouts

## goal

Keep verified release promotion fast and recoverable while making owned reproducible control-checkout caches retire automatically as material is superseded.

## why

The bounded repository inventory reports about 7 GiB of local release checkpoints. The active 0.46.0 promotion control checkout is still used for 0.53.1 and accounts for 1.8 GiB on disk, including 951 MiB of all-targets output and 283 MiB of managed Chromium under its own cache, alongside a separate Rust target under the product. The historic 0.45.0 control copy occupies another 476 MiB. Current lock-aware pruning handles each root's target history and verified package archives, but no normal promotion entry point owns the lifetime of the control checkout's generated storage.

## non-goals

- Do not delete or relocate an active checkout, Git objects, unique receipts, or evidence.
- Do not automatically adopt unmarked historical paths or permit deletion by age alone.
- Do not change certification predicates, registry publication permissions, or public deployment behavior.

## slices

- global_gate: none

### S1 — Account for and retire owned generated promotion caches
- **Status**: done
- **DependsOn**: [x-e6aca777, r-8ca11248]
- **Files**: `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/cache/repository-cache.script.ts`, `new:tools/scripts/cache/promotion-cache.service.ts`, `new:tools/scripts/cache/promotion-cache.spec.ts`, `docs/repository-cache-lifecycle.md`, `libs/repository-cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.spec.ts`
- **Gate**: type
- **Decisions**: Reuse repository-cache ownership, safe path and stable lock primitives. Add an exact promotion lifecycle witness for generated paths created by the supported control entry point. Roll the witness forward only after verifying the successful release and preserving its evidence. Keep active attempts resumable after a crash. Record old unmarked control copies in inventory and defer any adoption to a separately verified migration.
Start from a measured directory inventory. The implementation must bound retained generated storage by automatically releasing provably superseded owned targets and reproducible caches, rather than only adding diagnostics. Preserve the active required runtime, tracked checkout, Git metadata and release receipts. Do not follow symlinks or share mutable cache across trust scopes.
- acceptance:
  - "Run `bun test tools/scripts/cache/promotion-cache.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts`. Model two consecutive promotions, normal successful finalization, a failed and interrupted attempt, held locks, and unsafe or foreign paths. Assert that only inactive generated data from superseded owned attempts is reclaimed and that exact source and receipt evidence remains."
  - "Run `bun run typecheck` and `bun run validate`. Demonstrate a scratch control checkout before and after the normal release entry points without a registry write, showing bounded retained bytes, untouched repository state and an auditable disposal result. Compare real inventory without mutating unmarked historical checkouts."
- shipped-in: `380d787fd002`
- ledger: {"activeMs":15292,"agent":"gpt-6.2-sol","at":"2026-12-28T17:51:48.292Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a59dcd19-S1/bound-generated-cache-storage-in-release","wallMs":15292}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/cache/promotion-cache.spec.ts,tools/scripts/release/engine/tests/release_gates.spec.ts @48627d4
- review-log: approved by gpt-6-luna — verified at ba972cd2b762, validate exit 0 and tests 93/93 claimed, no recorded run cited; acceptance 2/2: (1) At exact landing ba972cd2b7626ca4864eb33655f5ef29a017d9f0, the prescribed two-file suite passed 79/79 with 394 assertions. Promotion specs exercise consecutive… (2) At exact landing, `bun run typecheck` and `bun run validate` both exited 0. Inspected retained scratch control inventory: checkpoint inventory complete with no… — Independent review of exact source landing ba972cd2b7626ca4864eb33655f5ef29a017d9f0. Ran prescribed focused suite (79/79, 394 assertions) plus the full S1 suite (93/93, 458 assertions); typecheck and validate both passed. Verified shipped-in 380d787fd002 is an ancestor and is covered. Reviewed release finish gating and promotion witness checks; empirical control inventory is complete and records current/recent targets; tests preserve unmarked historical control.

## acceptance

- Run `bun test tools/scripts/cache/promotion-cache.spec.ts tools/scripts/release/engine/tests/release_gates.spec.ts`. Model two consecutive promotions, normal successful finalization, a failed and interrupted attempt, held locks, and unsafe or foreign paths. Assert that only inactive generated data from superseded owned attempts is reclaimed and that exact source and receipt evidence remains.
- Run `bun run typecheck` and `bun run validate`. Demonstrate a scratch control checkout before and after the normal release entry points without a registry write, showing bounded retained bytes, untouched repository state and an auditable disposal result. Compare real inventory without mutating unmarked historical checkouts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T17:13:05.779Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-a59dcd19-all/bound-promotion-control-build-cache"}
