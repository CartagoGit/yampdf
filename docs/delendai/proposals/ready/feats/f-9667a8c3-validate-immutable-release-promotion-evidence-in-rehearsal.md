---
id: f-9667a8c3
title: "Validate immutable release promotion evidence in rehearsal"
kind: feat
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T14:27:58.298Z
---

# f-9667a8c3 — Validate immutable release promotion evidence in rehearsal

## goal

Make the fixed candidate design from v-795b5c5a executable and testable before migrating any live release workflow.

## why

PR #110 proves that the direct develop head is certified but sits in the way of unrelated integrations. The proposed fixed ref can only replace that procedure after its exact source, protected merge, evidence and cleanup checks are independently verified.

## non-goals

- Do not activate the new promotion route, modify branch protections, move any live refs, write registries or deploy.

## slices

- global_gate: none

### S1 — Verify candidate and protected PR evidence without writes
- **Status**: pending
- **Files**: `new:tools/scripts/release/engine/fixed-promotion-evidence.service.ts`, `new:tools/scripts/release/engine/tests/fixed-promotion-evidence.spec.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Add a read-only evidence validator for the prospective protocol. Reuse the production check and certification validators. Keep legacy promotions and publication entry points untouched until migration is reviewed.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/fixed-promotion-evidence.spec.ts` with a disposable Git fixture where develop advances while the pinned release branch stays fixed. Reject stale refs, incorrect CI scope, duplicate promotions and wrong merge evidence."
  - "Run `bun run validate` and confirm PR #110 and origin/develop stay on their existing commits."

## acceptance

- Run `bun test tools/scripts/release/engine/tests/fixed-promotion-evidence.spec.ts` with a disposable Git fixture where develop advances while the pinned release branch stays fixed. Reject stale refs, incorrect CI scope, duplicate promotions and wrong merge evidence.
- Run `bun run validate` and confirm PR #110 and origin/develop stay on their existing commits.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T14:28:10.185Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-9667a8c3-all/work"}
