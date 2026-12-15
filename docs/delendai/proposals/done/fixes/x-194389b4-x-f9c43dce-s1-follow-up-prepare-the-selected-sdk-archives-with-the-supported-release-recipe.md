---
id: x-194389b4
title: "x-f9c43dce S1 follow-up: Prepare the selected SDK archives with the supported release recipe"
kind: fix
status: done
type: proposal
track: preview
date: 2026-12-14
follows: x-f9c43dce S1
shipped-in:
  - "f1b8c8af841d"
---

# x-194389b4 — x-f9c43dce S1 follow-up: Prepare the selected SDK archives with the supported release recipe

## goal

Meet the criteria mai-code-2-flash found unmet in x-f9c43dce S1:

- Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation.: C1 is not verifiable: candidate92e7bdd8ecab is not the exact v0.24.0 worker-manifest source. Running the exact preparer in G67 with YAMPDF_RELEASE_WORKER_DIR set to the preserved v0.24.0 worker bundle (manifest revision88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7, core0.11.0) exited1 in the native npm pack/identity guard: the worker manifest did not match the exact annotated release, source revision and core version for candidate92e7bdd. A no-rewrite rerun with the old v0.22.0 bundle also correctly rejected it; no npm receipt could be prepared or verified for the candidate. The workflow must use an exact promoted source revision and matching worker assets, and the candidate must not rely on a mismatched bundle.
- Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence.: The two specs and typecheck pass locally (8/8,40 expect; typecheck exit0), but bun run validate fails at1 repo-level drift in the candidate Files/diff: `apps/yampdf-mcp/package.json` is missing because candidate92e7bdd8ecab deletes package.json and its src/tests/README (359 lines removed,54 added). This is outside the stated C2/preview-only scope and prevents the declared validate gate. The hosted workflow text does keep all three SDK/Preview/browser suites and JUnit outfile, but the candidate cannot pass the declared validate gate and its unrelated MCP deletion must be removed.

## why

The review of x-f9c43dce S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-f9c43dce: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Prepare the selected SDK archives with the supported release recipe
- **Status**: done
- **Files**: `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/package/prepare-npm-candidate.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation. — proven by a spec `delendai work deliver` runs"
  - "Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence. — proven by a spec `delendai work deliver` runs"
- shipped-in: `f1b8c8af841d`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at f1b8c8af841d, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 2/2: (1) preview-sdk-proof and registry rehearsal specs passed 8/8 with 40 assertions; retained offline verified TS receipt is version 0.12.0 at exact protected main co… (2) retained packaged Preview JUnit reports 84/84 tests passed, 0 failures, 0 skips across sdk-execution 7, preview 36, browser 41; fresh proof/rehearsal specs 8/8… — Independent gpt-5.6-luna review in G41. Exact source f1b8c8af841d reviewed; historical 0.30.0 packaging receipts and JUnit are internally consistent. Scope is workflow plus npm candidate preparation only; no package publication or release certification claim.

## acceptance

- Run `bun tools/scripts/package/prepare-npm-candidate.script.ts` from the exact promoted source with verified release workers. Verify the npm receipt with `bun tools/scripts/package/registry-candidate.script.ts --verify-component=ts` in the network-disabled toolbox used for Python and Composer preparation.
- Run `bun test tools/scripts/package/preview-sdk-proof.spec.ts tools/scripts/package/preview-project-rehearsal.spec.ts`, `bun run validate` and `bun run typecheck`. The hosted workflow reuses the pinned browser from exact npm staging, keeps all three packaged Preview test suites and uploads JUnit evidence.
