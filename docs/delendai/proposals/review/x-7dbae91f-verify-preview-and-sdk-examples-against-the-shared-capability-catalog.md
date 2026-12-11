---
id: x-7dbae91f
title: "Verify Preview and SDK examples against the shared capability catalog"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T04:51:37.154Z
---

# x-7dbae91f — Verify Preview and SDK examples against the shared capability catalog

## goal

Certify existing Preview behavior with the current native mergeFiles capability and shared MCP SDK examples.

## why

Exact v0.10.0 hosted Preview found six stale assertions after the new core operation and canonical SDK example generator landed. The UI correctly lists the new operation, and the localized source examples use the supported Preview startup and packaged PHP fallback. Tests should use the compiled catalog and verify public behavior.

## non-goals

- Keep the fix scoped to test evidence for the release candidate.

## slices

- global_gate: none

### S1 — Check canonical operation lists and shared SDK examples in the browser suite
- **Status**: pending
- **Files**: `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Compare rendered capabilities with the generated catalog and exercise the shared SDK example generator through its existing Preview export. Continue testing explicit Preview startup and Composer compatibility and add an assertion for the packaged PHP override.
- acceptance:
  - "`bun run test:preview` passes all Preview browser and server tests, including the hosted failures."
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts` passes canonical compiler regressions."
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @4d11459
- ledger: {"activeMs":104591,"agent":"gpt-6.2-sol","at":"2026-12-11T04:58:11.591Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-7dbae91f-S1/preview-shared-catalog-assertions","wallMs":104591}
- shipped-in: `7d629ee06935`

## acceptance

- `bun run test:preview` passes all Preview browser and server tests, including the hosted failures.
- `bun test tools/scripts/capabilities/capabilities.spec.ts` passes canonical compiler regressions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T04:51:40.791Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-7dbae91f-all/preview-shared-catalog-assertions"}
