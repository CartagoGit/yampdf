---
id: x-55f0a336
title: "Recover native consumer receipts and safe stress proof cleanup"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T16:09:58.478Z
---

# x-55f0a336 — Recover native consumer receipts and safe stress proof cleanup

## goal

Retain verified evidence across native workflow runs and prevent replacement of synthetic stress proof directories before disposal.

## why

Retired work 1f8e95b0 and 44d77384a contains unintegrated proof and ownership checks. The current workflow adds Windows cache verification and the shared cache implementation moved into libs.

## non-goals

- No release promotion rule changes, workflow dispatch, external upload, registry changes or historical proof claims.

## slices

- global_gate: none

### S1 — Bind the current five native consumer jobs and their evidence to exact inputs
- **Status**: review
- **Files**: `.github/workflows/native-consumer.yml`, `tools/scripts/ci/workflows.script.ts`, `new:tools/scripts/ci/native-consumer-certification.service.ts`, `new:tools/scripts/ci/native-consumer-certification.script.ts`, `new:tools/scripts/ci/native-consumer-certification.spec.ts`
- **Gate**: type
- **Decisions**: Recover the native proof branch, adapt to current Windows ACL checks and smoke evidence and reject incomplete or stale attempts. Preserve current release policy.
- acceptance:
  - "Run `bun test tools/scripts/ci/native-consumer-certification.spec.ts` with current workflow and synthetic matrix evidence."
  - "Run `bun tools/scripts/ci/workflows.script.ts` for workflow contracts."
- shipped-in: `ceb635d2de03`
- review-state: in_review
- review-implementer: gpt-6.3-astra

### S2 — Validate trusted stress proof ancestors before creation and disposal
- **Status**: review
- **Files**: `docs/repository-cache-lifecycle.md`, `tools/scripts/benchmark/file-merge-stress.service.ts`, `tools/scripts/cache/checkpoint-artifact.service.ts`, `tools/scripts/cache/checkpoint-artifact.spec.ts`, `libs/repository-cache/repository-cache.service.ts`, `tools/scripts/cache/repository-cache.spec.ts`
- **Gate**: type
- **Decisions**: Recover stress cleanup checks in their current shared implementation. Keep concurrent trusted creation and the existing private cache ownership contract.
- acceptance:
  - "Run `bun test tools/scripts/cache/checkpoint-artifact.spec.ts tools/scripts/cache/repository-cache.spec.ts` for path ownership, retention and concurrent creation behavior."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`."
- shipped-in: `3898a1226520`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/ci/native-consumer-certification.spec.ts` with current workflow and synthetic matrix evidence.
- Run `bun tools/scripts/ci/workflows.script.ts` for workflow contracts.
- Run `bun test tools/scripts/cache/checkpoint-artifact.spec.ts tools/scripts/cache/repository-cache.spec.ts` for path ownership, retention and concurrent creation behavior.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":863000,"agent":"gpt-6.3-astra","at":"2026-12-29T16:10:15.255Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-55f0a336-all/native-and-cache-evidence","wallMs":805031000}
