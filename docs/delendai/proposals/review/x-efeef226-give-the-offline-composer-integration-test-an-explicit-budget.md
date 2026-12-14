---
id: x-efeef226
title: "Give the offline Composer integration test an explicit budget"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:56:26.228Z
---

# x-efeef226 — Give the offline Composer integration test an explicit budget

## goal

Allow the complete root Composer consumer integration to run under a bounded test timeout in hosted CI.

## why

At 81bc753217aa the bindings-tier1 job killed a dangling Docker process at Bun's default 5000ms in GitHub Actions run 49385729841, job 152001470251. This test starts five offline containers and creates a tagged local VCS fixture. It needs a per-test integration budget.

## non-goals

- Do not skip the compatibility test, relax its assertions, alter Docker configuration or change package publication.

## slices

- global_gate: none

### S1 — Set the timeout at the Composer integration test
- **Status**: review
- **Files**: `tools/scripts/package/composer-root-compatibility.spec.ts`
- **Gate**: type
- **Decisions**: Specify a 60-second timeout on this one integration test so every test entrypoint uses the same budget and Bun still bounds the full fixture.
- acceptance:
  - "`bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` completes all assertions using the repository toolbox and the fixture remains offline."
  - "`bun run validate` passes."
- shipped-in: `587d790f1cb6`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` completes all assertions using the repository toolbox and the fixture remains offline.
- `bun run validate` passes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":278000,"agent":"gpt-6-luna","at":"2026-12-14T20:56:31.517Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-efeef226-all-G2/composer-root-test-budget","wallMs":278000}
