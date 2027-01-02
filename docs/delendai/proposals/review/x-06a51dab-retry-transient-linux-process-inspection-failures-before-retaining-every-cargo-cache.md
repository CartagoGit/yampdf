---
id: x-06a51dab
title: "Retry transient Linux process inspection failures before retaining every Cargo cache"
kind: fix
status: review
type: proposal
track: quality
date: 2027-01-02
delendai-version: 0.6.4
createdAt: 2027-01-02T04:47:56.038Z
---

# x-06a51dab — Retry transient Linux process inspection failures before retaining every Cargo cache

## goal

Keep repository cache collection usable during concurrent process startup without treating an unreadable process as idle.

## why

A live DelendAI criterion run failed one retention check. Two fresh JUnit runs passed but a third retained another target as active. A read-only probe measured four uncertain inventories in eighty full snapshots during transient access denials.

## non-goals

- Never ignore persistent access errors, bypass process ownership checks, loosen inspection limits or log process data.

## slices

- global_gate: none

### S1 — Bound transient retries across a whole process sweep and test fail-closed behavior
- **Status**: review
- **Files**: `libs/repository-cache/repository-cache.service.ts`, `new:libs/repository-cache/process-inspection.helper.ts`, `tools/scripts/cache/repository-cache.spec.ts`, `docs/repository-cache-lifecycle.md`
- **Gate**: type
- **Decisions**: Re-read the affected processes from ownership through target discovery, retaining any observed use. Use one bounded backoff per round across all pending processes. Keep persistent errors conservative.
- acceptance:
  - "Run `bun test tools/scripts/cache/repository-cache.spec.ts` with deterministic transient, persistent and disappeared process cases and verify real active targets remain protected."
  - "Run `bun run typecheck` and `bun run validate`. Repeat the live repository cache suite with the same JUnit reporter used by delivery."
- shipped-in: `d8b48e55385f`
- review-state: in_review
- review-implementer: gpt-6.3-astra
- criterion-evidence: 1 pass tools/scripts/cache/repository-cache.spec.ts @65da44b

## acceptance

- Run `bun test tools/scripts/cache/repository-cache.spec.ts` with deterministic transient, persistent and disappeared process cases and verify real active targets remain protected.
- Run `bun run typecheck` and `bun run validate`. Repeat the live repository cache suite with the same JUnit reporter used by delivery.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2027-01-02T04:48:05.508Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-06a51dab-all/cache-process-race"}
