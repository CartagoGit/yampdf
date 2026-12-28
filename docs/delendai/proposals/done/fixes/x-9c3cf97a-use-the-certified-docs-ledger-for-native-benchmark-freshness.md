---
id: x-9c3cf97a
title: "Use the certified Docs ledger for native Benchmark freshness"
kind: fix
status: done
type: proposal
track: benchmark
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T19:19:07.388Z
shipped-in:
  - "137bda699d072ca34e7971e48af2380e82143da6"
---

# x-9c3cf97a — Use the certified Docs ledger for native Benchmark freshness

## goal

Show a hosted native Benchmark as current when its exact tag and commit match the released Docs distribution ledger.

## why

The paired v0.54.0 GitHub Docs artifact from run 52365896496 includes the exact native receipts but labels them historical because Studio reads the previous ledger from the source checkout. Docs already verifies and resolves the reconciled ledger.

## non-goals

- Changing an existing tag or release asset, publishing a registry package, or deploying Pages.

## slices

- global_gate: none

### S1 — Bind benchmark freshness to the verified Docs release
- **Status**: done
- **DependsOn**: [f-00dba557, c-489ae27a]
- **Files**: `apps/benchmarks/src/data/studio-evidence.service.ts`, `apps/benchmarks/tests/studio.spec.ts`, `apps/docs/src/data/distribution-ledger.service.ts`, `apps/docs/src/server/build.script.ts`, `apps/docs/tests/distribution-ledger.spec.ts`
- **Gate**: type
- **Decisions**: Reuse the release identity from the verified distribution context. Keep the existing checkout ledger fallback for the standalone Studio and unpaired Docs. Verify both the release tag and commit.
- acceptance:
  - "Run `bun test apps/benchmarks/tests/studio.spec.ts apps/docs/tests/distribution-ledger.spec.ts apps/docs/tests/benchmarks.spec.ts` with the exact native and paired Benchmark evidence. Verify fresh, historical and unpaired behavior."
  - "Run `bun run typecheck` and `bun run validate`. Reproduce the original paired build against the retained v0.54.0 hosted receipts and check the matching released Docs projection."
- shipped-in: `169b70622720`
- ledger: {"activeMs":54093,"agent":"gpt-6.2-sol","at":"2026-12-28T19:23:08.093Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-9c3cf97a-S1/use-the-certified-docs-ledger-for-native","wallMs":54093}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass apps/benchmarks/tests/studio.spec.ts,apps/docs/tests/distribution-ledger.spec.ts,apps/docs/tests/benchmarks.spec.ts @d568943
- review-log: approved by gpt-6-luna — verified at 137bda699d07, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 2/2: (1) Executed in review worktree with exact hosted receipts (run 52364267532), retained paired benchmark artifact; 13 pass, 110 assertions. Exact replay log records… (2) Review worktree typecheck and validate both passed. Exact replay confirms same release tag/revision/ledger and receipt page counts; paired Docs hosted browser …

## acceptance

- Run `bun test apps/benchmarks/tests/studio.spec.ts apps/docs/tests/distribution-ledger.spec.ts apps/docs/tests/benchmarks.spec.ts` with the exact native and paired Benchmark evidence. Verify fresh, historical and unpaired behavior.
- Run `bun run typecheck` and `bun run validate`. Reproduce the original paired build against the retained v0.54.0 hosted receipts and check the matching released Docs projection.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T19:19:13.026Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-9c3cf97a-all/docs-native-release-ledger"}
