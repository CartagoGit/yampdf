---
id: x-ac9852ab
title: "Reject historical registry candidates before building when their tooling is absent"
kind: fix
status: ready
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T21:22:26.459Z
---

# x-ac9852ab — Reject historical registry candidates before building when their tooling is absent

## goal

Validate the exact tagged tree's registry candidate entrypoints before allocating native build or artifact download steps.

## why

Registry candidate run 49394047791 successfully verified ts/v0.11.7 and promotion 51. It spent more than two minutes building and priming dependencies before failing because the exact tagged revision 88b8cdd3 lacks prepare-npm-candidate.script.ts. The newer certified ts/v0.11.8 contains that command. Published tags and exact-tree provenance must remain intact.

## non-goals

- Do not retag an existing promotion or inject newer tooling into a historical release tree.
- Do not change registry publication, worker assets, or transport verification.

## slices

- global_gate: none

### S1 — Check required entrypoints at the certified commit before running builds
- **Status**: pending
- **Files**: `.github/workflows/registry-candidate.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Perform the read-only Git tree check in the existing promotion/provenance step. Check the shared staging and verification entrypoint for all components and the native npm preparer for TypeScript only. Keep the candidate checkout and downstream receipt checks exact. Ensure the workflow audit verifies the preflight is before setup and build steps.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` verifies the preflight runs before preparer tool setup and offline verification remains intact."
  - "`bun run validate` passes. The preflight rejects the real ts/v0.11.7 tree before any build and accepts ts/v0.11.8, while a non-npm component does not require the npm preparer."

## acceptance

- `bun tools/scripts/ci/workflows.script.ts` verifies the preflight runs before preparer tool setup and offline verification remains intact.
- `bun run validate` passes. The preflight rejects the real ts/v0.11.7 tree before any build and accepts ts/v0.11.8, while a non-npm component does not require the npm preparer.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T21:22:36.155Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-ac9852ab-all-G2/registry-historical-tooling-preflight"}
