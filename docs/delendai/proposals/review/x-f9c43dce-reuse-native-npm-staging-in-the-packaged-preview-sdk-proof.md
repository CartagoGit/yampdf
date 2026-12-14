---
id: x-f9c43dce
title: "Reuse native npm staging in the packaged Preview SDK proof"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T16:40:05.627Z
---

# x-f9c43dce — Reuse native npm staging in the packaged Preview SDK proof

## goal

Share the repaired native npm preparer and its verified browser with the hosted packaged Preview SDK proof, preserving isolated Python, PHP and receipt verification.

## why

The packaged Preview proof still prepares npm in a network-disabled toolbox, the same staging path that failed the v0.24.0 npm job after the installed SDK smoke began exercising a verified browser and a cold Sass cache.

## non-goals

- Changing SDK or Preview runtime behavior.
- Publishing any new registry packages from the packaged proof workflow.

## slices

- global_gate: none

### S1 — Prepare the selected SDK archives with the supported release recipe
- **Status**: review
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/package/prepare-npm-candidate.script.ts`
- **Gate**: type
- **Decisions**: Invoke the common, pinned npm staging recipe with the detached project checkout as its working directory so it can also rehearse earlier tags. Reuse its verified browser cache in the existing Preview browser harness. Keep Python, Composer and receipt verification network-disabled.
- acceptance:
  - "Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation."
  - "Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence."
- shipped-in: `92e7bdd8ecab`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation.
- Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":136550,"agent":"gpt-6-luna","at":"2026-12-14T16:40:10.024Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-f9c43dce-all-G2/preview-sdk-native-preparer","wallMs":136550}
