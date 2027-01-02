---
id: x-911e754c
title: "Recover an exact npm release after a protected workflow repair"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:38:15.270Z
shipped-in:
  - "bdce89def3f183eff4d7f785f79571c6a920f071"
---

# x-911e754c — Recover an exact npm release after a protected workflow repair

## goal

Retry an unchanged certified npm release through a corrected protected main workflow without retagging or publishing an artificial SDK bump.

## why

The 0.18.5 npm run 52410284635 failed before publication in Preview candidate preparation. Its immutable source and release worker files are already certified; the old workflow has the bug, while the existing retry only dispatches at the original main SHA.

## non-goals

- Relaxing normal exact-head dispatch, retagging a release, repeating a registry write when an earlier submission may have occurred, or publishing from an hourly observer.

## slices

- global_gate: none

### S1 — Admit only an explicitly authorized exact npm recovery on certified protected main
- **Status**: done
- **Files**: `.github/workflows/publish-npm.yml`, `.github/workflows/preview-sdk-proof.yml`, `tools/scripts/release/release.script.ts`, `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-release.spec.ts`, `tools/scripts/package/registry-publication-workflows.spec.ts`, `tools/scripts/ci/preview-sdk-workflow.spec.ts`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Distinguish original certified SDK source and later protected workflow revision. Require exact annotated project and component tags, original merged promotion and successful source certification, a separately certified current main workflow, a terminal existing attempt proved to have stopped before registry mutation, and a live absent npm version. Fail closed on missing job evidence, any ambiguous submission, or tag conflicts. When a certified matching worker release is already public, verify its exact digests and reuse it read-only instead of rebuilding or reattaching it. Preserve the regular offline Preview proof, package integrity check, OIDC environment and lifecycle channel behavior.
- acceptance:
  - "Run `bun test tools/scripts/package/npm-release.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` with pre-write failure, ambiguous submission, current and original source mismatch, newer lifecycle version, absent exact worker assets, and normal publishing fixtures."
  - "Run `bun run validate` and `bun run typecheck`. Demonstrate a read-only recovery plan for the original 0.18.5 release without writing any registry."
- shipped-in: `a3a049596d1d`
- ledger: {"activeMs":772896,"agent":"gpt-6.2-sol","at":"2026-12-29T01:38:33.896Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-911e754c-S1/recover-an-exact-npm-release-after-a-protected","wallMs":772896}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts,tools/scripts/package/registry-publication-workflows.spec.ts @b17209a
- review-log: approved by gpt-6-luna — verified at bdce89def3f1, validate exit 0 and tests 76/77 claimed, no recorded run cited; acceptance 2/2: (1) Ran the declared npm-release.spec.ts and registry-publication-workflows.spec.ts plus preview-sdk-workflow.spec.ts in the isolated review unit: 76 passed, one e… (2) bun run typecheck and bun run validate both exited 0 in the isolated review unit. The read-only historical preflight passed at a5bf9723d; GitHub API confirms t… — Approved the exact delivery merge bdce89def3f183eff4d7f785f79571c6a920f071. I reviewed the delivery range bdce89def3f183eff4d7f785f79571c6a920f071^1..bdce89def3f183eff4d7f785f79571c6a920f071. Recovery staging/planning is read-only and has no OIDC environment or token; only publish-npm receives id-token:write after candidate admission, packaged Preview success, and a publish plan. Recovery is bound to the exact protected workflow SHA, original promotion/source certification, conclusive no-write prior attempts, exact successful candidate attempt, exact artifact identity and digest, internal archive receipts, absent npm version, and unchanged lifecycle channel. Normal exact-head publishing stays separately admitted.

## acceptance

- Run `bun test tools/scripts/package/npm-release.spec.ts tools/scripts/package/registry-publication-workflows.spec.ts` with pre-write failure, ambiguous submission, current and original source mismatch, newer lifecycle version, absent exact worker assets, and normal publishing fixtures.
- Run `bun run validate` and `bun run typecheck`. Demonstrate a read-only recovery plan for the original 0.18.5 release without writing any registry.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T00:38:20.804Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-911e754c-all-G17/recover-exact-npm-after-workflow-repair"}
