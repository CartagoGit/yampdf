---
id: x-c60236da
title: "Make Preview projection cancellation prove and reap its owned descendant"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:45:53.434Z
---

# x-c60236da — Make Preview projection cancellation prove and reap its owned descendant

## goal

Make the cancellation regression wait for its exact projection container and detached child to be ready before aborting, then verify only that test-owned container and run directory were reaped.

## why

Hosted Preview suite run 52415542331 failed at apps/preview/tests/projection.spec.ts:764. Its beforeContainers snapshot contained yampdf-projection-18994-460e767f-3eb, while the final Docker listing was empty. The hosted diff shows a disappearing baseline container, not a new leaked container from the current test. The cancellation test also aborts after a one-second timer without waiting for its own container or child, so RUNTIME_CANCELLED can pass without proving that the descendant was ever started. The focused fix must verify a test-specific readiness marker and exact randomized container identity before abort, then assert owned cleanup without requiring unrelated preexisting containers to persist. Evidence: .cache/yampdf/checkpoints/release-0.56.1/preview-baseline-52415542331.log.

## non-goals

- Do not change projection runtime cancellation, process-group, container-removal, timeout, or resource-bound implementation.
- Do not weaken leak detection or accept cancellation before the owned descendant is ready.
- Do not rerun hosted CI or the broad Preview suite as part of this proposal.
- Do not modify other Preview tests or production files.

## slices

- global_gate: none

### S1 — Make inherited-pipe cancellation assert exact owned startup and cleanup
- **Status**: review
- **Files**: `apps/preview/tests/projection.spec.ts`
- **Gate**: e2e
- **Decisions**: Reuse the existing projection run-directory and cidfile polling helpers in this test file, adding only focused test-local readiness support if needed. Discover the request's randomized container identity from its newly created run directory, observe a unique descendant-start marker from that exact container, and only then abort. Assert the exact owned container and run directory are gone after RUNTIME_CANCELLED; do not require unrelated baseline containers to remain unchanged.
- acceptance:
  - "Scenario: `bun test apps/preview/tests/projection.spec.ts --test-name-pattern 'cancellation kills container descendants that retain inherited pipes'` waits for this request's exact container and descendant readiness marker before aborting, observes RUNTIME_CANCELLED, and confirms the same owned container and run directory are gone."
  - "Scenario: the focused cancellation test cannot pass if cancellation happens before the owned descendant readiness marker, and it fails if the owned container or run directory remains after cleanup."
  - "Scenario: `bun test apps/preview/tests/projection.spec.ts --test-name-pattern 'cancellation kills container descendants that retain inherited pipes'` passes; `git diff --check` is clean and no production implementation path is changed."
- shipped-in: `f6ff337c44cc`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 1 pass apps/preview/tests/projection.spec.ts @2cad3fa
- criterion-evidence: 3 pass apps/preview/tests/projection.spec.ts @2cad3fa
- ledger: {"activeMs":786000,"agent":"gpt-6-luna","at":"2026-12-29T01:24:14.943Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-c60236da-S1/make-preview-projection-cancellation-prove-and","wallMs":786000}

## acceptance

- Scenario: `bun test apps/preview/tests/projection.spec.ts --test-name-pattern 'cancellation kills container descendants that retain inherited pipes'` waits for this request's exact container and descendant readiness marker before aborting, observes RUNTIME_CANCELLED, and confirms the same owned container and run directory are gone.
- Scenario: the focused cancellation test cannot pass if cancellation happens before the owned descendant readiness marker, and it fails if the owned container or run directory remains after cleanup.
- Scenario: `bun test apps/preview/tests/projection.spec.ts --test-name-pattern 'cancellation kills container descendants that retain inherited pipes'` passes; `git diff --check` is clean and no production implementation path is changed.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-29T00:45:59.761Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-c60236da-all-G2/projection-cancellation-proves-owned-descendant"}
