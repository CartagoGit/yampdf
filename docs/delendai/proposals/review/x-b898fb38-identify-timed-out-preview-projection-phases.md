---
id: x-b898fb38
title: "Identify timed-out Preview projection phases"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T23:08:09.883Z
---

# x-b898fb38 — Identify timed-out Preview projection phases

## goal

Expose which bounded stage timed out during server projections and have browser acceptance report the terminal error at the affected request immediately.

## why

In hosted job 162095554198 the validated 1280px server draft returned RUNTIME_TIMEOUT with a 13846 ms child budget. Existing browser draft was published in 289 ms and stayed visible. The same subprocess diagnostic covers Docker image inspection and contained work, so neither the available CI logs nor the successful local comparison establish the root cause.

## non-goals

- Raising the browser or server deadline, automatically retrying projection, changing Docker protections, altering request ownership or cleanup, or relaxing required publication assertions.
- Logging user source, data, paths, command arguments, process output, container IDs or environment values.

## slices

- global_gate: none

### S1 — Report the bounded projection phase and explicit request outcome
- **Status**: review
- **Files**: `apps/preview/src/server/projection-resource.service.ts`, `apps/preview/src/server/projection-runtime.service.ts`, `apps/preview/tests/projection.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: Preserve diagnostic code, operation, JSON shape and HTTP status. Add only known phase labels and finite monotonic millisecond durations to the existing bounded message. Distinguish toolbox image inspection from contained validation, callback, render and PDF inspection where called, preserving the shared deadline and cleanup. Capture the explicit projection request sequence, status and fixed runtime error code in the browser fixture; fail immediately for that request's terminal server error while keeping existing successful publication, canvas and identity assertions.
- acceptance:
  - "Scenario: a controlled timed-out child reports its phase and finite elapsed time without user source, data or host subprocess details, and the same timer, abort and cleanup invariants hold."
  - "Scenario: the browser reports a correlated terminal projection response promptly, ignores unrelated/stale failures, and still requires a new rendered publication for success. Run `bun test apps/preview/tests/projection.spec.ts apps/preview/tests/design.spec.ts` with the already prepared native worker, browser, toolbox and fixtures."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`. The change must preserve the code, operation and HTTP 504 contract for RUNTIME_TIMEOUT."
- criterion-evidence: 2 fail apps/preview/tests/projection.spec.ts,apps/preview/tests/design.spec.ts @5e89ba6
- shipped-in: `97533c9bca8f`

## acceptance

- Scenario: a controlled timed-out child reports its phase and finite elapsed time without user source, data or host subprocess details, and the same timer, abort and cleanup invariants hold.
- Scenario: the browser reports a correlated terminal projection response promptly, ignores unrelated/stale failures, and still requires a new rendered publication for success. Run `bun test apps/preview/tests/projection.spec.ts apps/preview/tests/design.spec.ts` with the already prepared native worker, browser, toolbox and fixtures.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`. The change must preserve the code, operation and HTTP 504 contract for RUNTIME_TIMEOUT.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T23:08:21.162Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-b898fb38-all/label-projection-timeout-phases"}
