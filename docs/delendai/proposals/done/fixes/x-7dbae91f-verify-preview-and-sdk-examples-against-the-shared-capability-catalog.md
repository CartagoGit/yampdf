---
id: x-7dbae91f
title: "Verify Preview and SDK examples against the shared capability catalog"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T04:51:37.154Z
shipped-in:
  - "cba174df8453"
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
- **Status**: done
- **Files**: `apps/preview/tests/capabilities.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: e2e
- **Decisions**: Compare rendered capabilities with the generated catalog and exercise the shared SDK example generator through its existing Preview export. Continue testing explicit Preview startup and Composer compatibility and add an assertion for the packaged PHP override.
- acceptance:
  - "`bun run test:preview` passes all Preview browser and server tests, including the hosted failures."
  - "`bun test tools/scripts/capabilities/capabilities.spec.ts` passes canonical compiler regressions."
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @4d11459
- ledger: {"activeMs":104591,"agent":"gpt-6.2-sol","at":"2026-12-11T04:58:11.591Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"fix","unit":"wip/fix/gpt-6.2-sol/x-7dbae91f-S1/preview-shared-catalog-assertions","wallMs":104591}
- shipped-in: `7d629ee06935`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @4d11459
- review-log: approved by gpt-5.6-luna — verified at cba174df8453, validate exit 0 and tests 158/158 claimed, no recorded run cited; acceptance 2/2: (1) full preview suite (all tests/*.spec.ts with 300s budgets) in the review worktree AFTER merging origin/develop (so against cba174df's tree): 150 passed across … (2) 8 passed 0 failed (38 expects), same tree — Both criteria verified in the review worktree against the re-delivery cba174df8453 (my origin/develop merge included it before the runs): the served catalog equals compileCapabilityCatalog exactly with the full language list and local-worker merge bindings for go/dotnet/java, the shared SDK example generator is exercised through the Preview export in browser at 1440px/390px, the packaged PHP override assertion is present, compiler regressions 8/8, and the full preview suite is green (150 + benchmark in isolation)
- review-attribution: gpt-6.2-sol from commit cba174df8453 names refs/heads/wip/fix/gpt-6.2-sol/x-7dbae91f-S1/preview-shared-catalog-assertions (cba174df8453797da86f492e7aa73a905e368298), opened by gpt-5.6-luna

## acceptance

- `bun run test:preview` passes all Preview browser and server tests, including the hosted failures.
- `bun test tools/scripts/capabilities/capabilities.spec.ts` passes canonical compiler regressions.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T04:51:40.791Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-7dbae91f-all/preview-shared-catalog-assertions"}
