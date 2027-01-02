---
id: r-8ca11248
title: "Bound retained stress-proof artifacts and inventory historical checkpoint residue"
kind: refactor
status: done
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T20:35:55.228Z
shipped-in:
  - "5c56566663c1a717c77f5dc14d229a6c864ab300"
---

# r-8ca11248 — Bound retained stress-proof artifacts and inventory historical checkpoint residue

## goal

Retain replayable proof receipts without accumulating regenerated corpora, temporary worker copies and output PDFs after each completed stress run; expose safe bounded historical checkpoint inventory and explicit verified compaction.

## why

Existing repository cleanup covers marked Cargo targets, fixtures and registry candidates, but excludes arbitrary checkpoints. Historical checkpoint inventory shows release-0.29.0 occupies about 836 MiB, release-0.35.0 315 MiB, and duplicated expectations.jsonl files of 49,127,790 bytes each have SHA-256 c473b7ecf8cf61d3a84d941d0945ebd6bfa015db414eedbf7eb45533f7e7dbc6. The native stress runner currently removes only input even after complete oracle success.

## non-goals

- No blanket age-based deletion of checkpoints, unmarked historical data, user inputs, release receipts, source files, other agent worktrees or current release evidence.
- Do not weaken the full independent PDF oracle, change benchmark semantics, remove explicit retention opt-in, or claim performance from synthetic tests.

## slices

- global_gate: none

### S1 — Own proof scratch and retain compact reproducible evidence by default
- **Status**: done
- **Files**: `tools/scripts/benchmark/file-merge-stress.service.ts`, `tools/scripts/benchmark/tests/runner.spec.ts`, `new:tools/scripts/cache/checkpoint-artifact.service.ts`, `new:tools/scripts/cache/checkpoint-artifact.spec.ts`, `tools/scripts/cache/repository-cache.script.ts`, `tools/scripts/cache/repository-cache.service.ts`, `docs/repository-cache-lifecycle.md`, `tools/scripts/benchmark/README.md`, `docs/quality.md`
- **Gate**: type
- **Decisions**: Reuse existing repository ownership and stable Linux lock principles for newly created owned output roots. The stress runner keeps exact source/workload/corpus/worker/oracle identity, output size and digest, request and expectation size/digests, compact summary and cleanup result. Default scratch artifacts are removed only after the full independent oracle succeeds and the summary is durably written; failures clean generated temporary scratch and retain bounded diagnostic evidence. Explicit --retain-artifacts preserves exact replay inputs/output for authorized debugging. Never adopt arbitrary pre-existing output roots, follow links, or remove foreign files. Inventory exposes historical immediate checkpoint directory totals and known generated duplicate identities through bounded non-following traversal, with unreadable/unsafe entries reported without reading secrets or mutating them. Legacy historical deletion is limited to explicit, verified migration of deterministic duplicate artifacts when exact retained reference, inactive ownership proof, receipt/hash/size and canonical retained copy are established under lock; if any proof is missing, preserve and explain. Current checkpoint and unique historical receipts are always preserved. Existing cache:inventory and cache:prune entrypoints use shared service; automatic cleanup of future owned artifacts occurs on completion and safe retry. Document path/retention and replay flags.
- acceptance:
  - "Run `bun test tools/scripts/cache/checkpoint-artifact.spec.ts tools/scripts/benchmark/tests/runner.spec.ts` with successful and failed oracle, explicit retention, duplicate/unique historical files, foreign ownership, symlink, busy lock and interruption fixtures; verify default leaves compact receipt and cleans only owned scratch."
  - "Run `bun run cache:inventory` on actual workspace and record bounded historical totals, verified duplicate digest and actionable preserved reasons; prove inventory leaves bytes and refs untouched."
  - "Run `bun run typecheck` and `bun run validate`; run an actual small native stress workload through the existing toolbox, verify output oracle and reproducible summary plus automatic cleanup, and another retained replay proof with exact matching digest."
- shipped-in: `454a5472a1f4`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 5c56566663c1, validate exit 0 and tests 30/30 claimed, no recorded run cited; acceptance 3/3: (1) Exact focused command passed 30/30 (170 assertions). It covers default receipt-only retention, explicit replay retention, failed teardown preservation, linked/… (2) Live inventory reported 421 checkpoint roots and 7,631,599,431 bytes, 398 measured and 23 partial, all with reason “Unsafe or foreign checkpoint member.” It re… (3) bun run typecheck and bun run validate passed. Fresh release-0.53.1 stress-lifecycle-default and stress-lifecycle-retained summaries both say validated for mer… — Independent review: the owned proof lifecycle is bounded and fail-closed. Fresh default and retained real 10-file replays independently validate the same output/request/expectation digests and teardown state. The live inventory is read-only in the no-arg path; a direct syscall trace found no checkpoint write opens, renames or unlinks. The all-ref hash changed during the interval due unrelated concurrent work, so I do not claim a stable global ref snapshot; the trace shows the inventory runner itself did not mutate refs. Git briefly opened and unlinked an ephemeral .git/index.lock.

## acceptance

- Run `bun test tools/scripts/cache/checkpoint-artifact.spec.ts tools/scripts/benchmark/tests/runner.spec.ts` with successful and failed oracle, explicit retention, duplicate/unique historical files, foreign ownership, symlink, busy lock and interruption fixtures; verify default leaves compact receipt and cleans only owned scratch.
- Run `bun run cache:inventory` on actual workspace and record bounded historical totals, verified duplicate digest and actionable preserved reasons; prove inventory leaves bytes and refs untouched.
- Run `bun run typecheck` and `bun run validate`; run an actual small native stress workload through the existing toolbox, verify output oracle and reproducible summary plus automatic cleanup, and another retained replay proof with exact matching digest.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1449667,"agent":"gpt-6.2-sol","at":"2026-12-20T20:36:07.349Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/r-8ca11248-all/checkpoint-artifact-retention","wallMs":4864667}
