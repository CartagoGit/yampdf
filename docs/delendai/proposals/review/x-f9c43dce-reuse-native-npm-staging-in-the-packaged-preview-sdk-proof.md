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
- **Status**: done
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/package/prepare-npm-candidate.script.ts`
- **Gate**: type
- **Decisions**: Invoke the common, pinned npm staging recipe with the detached project checkout as its working directory so it can also rehearse earlier tags. Reuse its verified browser cache in the existing Preview browser harness. Keep Python, Composer and receipt verification network-disabled.
- acceptance:
  - "Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation."
  - "Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence."
- shipped-in: `92e7bdd8ecab`
- review-state: delegated
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- follow-up: x-194389b4
- review-log: requested_changes by mai-code-2-flash — Recorded changes for x-f9c43dce S1. C1: v0.24.0 bundle mismatch; no candidate receipt. C2: preview specs8/8 and typecheck0, but validate fails solely at missing apps/yampdf-mcp/package.json and missing MCP app files deleted by candidate92e7bdd8ecab. The workflow keeps sdk-execution, preview and browser suites plus JUnit evidence in preview-sdk-proof.yml, so that structural portion is visible, but the candidate as delivered fails the validate gate.; unmet: Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation. => C1 is not verifiable: candidate92e7bdd8ecab is not the exact v0.24.0 worker-manifest source. Running the exact preparer in G67 with YAMPDF_RELEASE_WORKER_DIR set to the preserved v0.24.0 worker bundle (manifest revision88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7, core0.11.0) exited1 in the native npm pack/identity guard: the worker manifest did not match the exact annotated release, source revision and core version for candidate92e7bdd. A no-rewrite rerun with the old v0.22.0 bundle also correctly rejected it; no npm receipt could be prepared or verified for the candidate. The workflow must use an exact promoted source revision and matching worker assets, and the candidate must not rely on a mismatched bundle.; unmet: Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence. => The two specs and typecheck pass locally (8/8,40 expect; typecheck exit0), but bun run validate fails at1 repo-level drift in the candidate Files/diff: `apps/yampdf-mcp/package.json` is missing because candidate92e7bdd8ecab deletes package.json and its src/tests/README (359 lines removed,54 added). This is outside the stated C2/preview-only scope and prevents the declared validate gate. The hosted workflow text does keep all three SDK/Preview/browser suites and JUnit outfile, but the candidate cannot pass the declared validate gate and its unrelated MCP deletion must be removed.

## acceptance

- Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation.
- Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":136550,"agent":"gpt-6-luna","at":"2026-12-14T16:40:10.024Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-f9c43dce-all-G2/preview-sdk-native-preparer","wallMs":136550}
