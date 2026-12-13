---
id: x-b93e3ee6
title: "Give Preview merge cancellation fixtures a bounded worker readiness allowance"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T10:25:01.376Z
shipped-in:
  - "54ff3f564397"
---

# x-b93e3ee6 — Give Preview merge cancellation fixtures a bounded worker readiness allowance

## goal

Keep the real Preview cancellation integration test reliable under hosted CI while preserving a strict bound for cancelling an already active worker.

## why

In GitHub run 48960976289 at 00fcc7e0, the merge cancellation case missed its 3-second startup marker before any cancellation assertions ran. The previous repeat and merge cases passed, and the same order passed locally on Bun 1.4.3. The earlier x-35178a43 diagnostic confirmed a startup-phase miss rather than a stdin-end miss on that run. Local evidence does not establish whether the hosted worker was delayed or stalled.

## non-goals

- Keep Preview production routes, worker transport, cancellation semantics and worker termination assertions unchanged.
- Keep failure diagnostics for startup and stdin completion and keep fetch teardown bounded.

## slices

- global_gate: none

### S1 — Allow a longer fixture readiness budget and verify cancellation remains bounded
- **Status**: done
- **Files**: `apps/preview/tests/merge-session.spec.ts`
- **Gate**: e2e
- **Decisions**: Measure fixture startup and successful stdin completion against one finite monotonic readiness deadline sized for hosted load. Keep the existing shorter, separate limits for cancellation and cleanup. An intentionally delayed fixture must distinguish a late startup from an actual stall without relaxing production timing.
- acceptance:
  - "`YAMPDF_NO_SANDBOX=1 bun test apps/preview/tests/repeat.spec.ts apps/preview/tests/merge-session.spec.ts --timeout 60000` passes, including exact previous PDF bytes, digest, revision and worker-death checks."
  - "`bun test apps/preview/tests/merge-session.spec.ts -t 'cancelling an active merge worker preserves the previously published PDF'` passes with a controlled ignored-worktree startup delay above the former deadline, and a negative control still diagnoses a missing marker."
  - "`bun run typecheck` and `bun run validate` exit zero. The normal hosted Preview suite certifies the delivered tree before release promotion."
- criterion-evidence: 1 fail apps/preview/tests/repeat.spec.ts @dbf17ac
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @dbf17ac
- ledger: {"activeMs":109642,"agent":"gpt-6.2-sol","at":"2026-12-12T10:31:40.642Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-b93e3ee6-S1/give-preview-merge-cancellation-fixtures-a","wallMs":109642}
- shipped-in: `f1ec0061702b`
- criterion-evidence: 1 fail apps/preview/tests/repeat.spec.ts @dbf17ac
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @dbf17ac
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: glm-5.3-flash
- criterion-evidence: 1 fail apps/preview/tests/repeat.spec.ts @dbf17ac
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @dbf17ac
- criterion-evidence: 1 fail apps/preview/tests/repeat.spec.ts @dbf17ac
- criterion-evidence: 2 fail apps/preview/tests/merge-session.spec.ts @dbf17ac
- review-log: approved by glm-5.3-flash — verified at 54ff3f564397, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in this review unit (worker built locally, engine cache linked) at its current HEAD, which contains the re-delivery 54ff3f564397 (the i… (2) The named row passes green with the delayed fixture in place (0 fail, 8 expect() calls, exit 0, 3.92s). The delivery sizes the fixture readiness wait as one fi… (3) bun run typecheck exit 0; bun run validate PASS exit 0 in this review unit. The hosted-suite certification leg is the release-promotion process's own gate (own… — Independent reviewer (implementer gpt-6.2-sol). The re-delivery 54ff3f564397 is the integration merge of the same implementing unit; my HEAD contains it and every gate run above executed against that tree. The delivery keeps cancellation strict while sizing fixture readiness for hosted load: one finite 10s monotonic startup allowance replaces the 3s marker deadline that missed in GitHub run 48960976289, cancellation/cleanup bounds stay short and separate, the named missing-marker diagnostic and the startup/stdin-end split remain, and production timing is untouched (non-goals hold). The implementation-time 'criterion-evidence: fail @dbf17ac' lines were WIP records at an intermediate commit. testsPassing/testsTotal = 22 suite + 1 named row green in this unit.

## acceptance

- `YAMPDF_NO_SANDBOX=1 bun test apps/preview/tests/repeat.spec.ts apps/preview/tests/merge-session.spec.ts --timeout 60000` passes, including exact previous PDF bytes, digest, revision and worker-death checks.
- `bun test apps/preview/tests/merge-session.spec.ts -t 'cancelling an active merge worker preserves the previously published PDF'` passes with a controlled ignored-worktree startup delay above the former deadline, and a negative control still diagnoses a missing marker.
- `bun run typecheck` and `bun run validate` exit zero. The normal hosted Preview suite certifies the delivered tree before release promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T10:25:06.426Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b93e3ee6-all/work"}
