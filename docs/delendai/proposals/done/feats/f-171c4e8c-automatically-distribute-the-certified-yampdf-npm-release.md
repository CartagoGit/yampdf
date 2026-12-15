---
id: f-171c4e8c
title: "Automatically distribute the certified YamPdf npm release"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.22
createdAt: 2026-12-13T22:00:57.930Z
shipped-in:
  - "1b8bd1110204171720ce6e06a9d55872d9808c0e"
---

# f-171c4e8c — Automatically distribute the certified YamPdf npm release

## goal

Attach certified native workers to the exact GitHub project release, build the existing single SDK registry candidate, and automatically publish later npm releases through OIDC from main.

## why

The owner explicitly authorized automatic worker attachment and direct npm publication without per-release approval. The existing native artifact and registry candidate jobs are read-only and the publish-npm environment admits only main. The first public package still needs registry bootstrap before npm package settings can establish trusted publishing.

## non-goals

- Do not use the owner's interactive login or request a reusable npm token.
- Do not publish to any other registry or deploy an application.
- Do not publish before exact release certification or replace conflicting release assets.

## slices

- global_gate: none

### S1 — Orchestrate the certified GitHub worker release and single SDK publish
- **Status**: done
- **Files**: `.github/workflows/worker-artifacts.yml`, `.github/workflows/registry-candidate.yml`, `new:.github/workflows/publish-npm.yml`, `new:tools/scripts/package/npm-release.script.ts`, `new:tools/scripts/package/npm-release.spec.ts`, `docs/distribution.md`, `docs/delendai/PROJECT-POLICY.md`, `tools/scripts/release/release.script.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `product/yampdf/bindings/ts/package.json`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Reuse read-only workflow calls and exact tag/PR verification. Attach worker assets in a dedicated contents-write job after verifying exact manifest and checksums; preserve existing matching assets and fail on any conflict. Verify the one SDK candidate before passing it to a dedicated OIDC job on main with the publish-npm environment. If the public npm identity does not exist, retain the first certified tarball for owner bootstrap and skip OIDC. Configure direct publish on the trusted publisher once, then publish automatically on future certified TypeScript tag releases. Keep pre-alpha and prerelease channels separate from latest. Use the existing Git-only release entry point to dispatch the separately permissioned workflow without calling a registry command itself.
- acceptance:
  - "`bun test tools/scripts/package/npm-release.spec.ts --bail` proves exact artifacts, conflict and bootstrap handling, and safe channels without writes."
  - "`bun run typecheck` and `bun run validate` pass and the pipeline has only narrowly scoped attach and npm write jobs."
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @1b8bd11
- ledger: {"activeMs":598854,"agent":"gpt-6-luna","at":"2026-12-13T22:12:51.854Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-171c4e8c-S1/automatic-npm-release","wallMs":598854}
- shipped-in: `1b8bd1110204`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @1b8bd11
- review-log: approved by gpt-5.6-luna — verified at 1b8bd1110204, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 2/2: (1) current develop 45644f95c focused suite passed 14/14 with 342 assertions; shipped-in 1b8bd1110204 verified as exact ancestor and workflow inspected for narrow … (2) typecheck exit 0; validate PASS exit 0; publish-npm workflow reviewed: only attach jobs have contents write, only publish job has id-token write — Independent gpt-5.6-luna review: public OIDC run 49195075915 succeeded on certified main merge; checkpoint records exact package integrity and publication. No S1 blocker.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/f-171c4e8c-S1/automatic-npm-release on develop (refs/heads/wip/implement/gpt-6-luna/f-171c4e8c-S1/automatic-npm-release) (1b8bd1110204171720ce6e06a9d55872d9808c0e), opened by gpt-5.6-luna

### S2 — Select the best published npm lifecycle as latest
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `.github/workflows/publish-npm.yml`, `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-release.spec.ts`, `docs/distribution.md`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: type
- **Decisions**: Use the existing OIDC-protected job to reconcile latest after publishing a certified archive or confirming its registry integrity. Prefer stable, beta, alpha, then prealpha. Preserve lifecycle dist-tags and require the npm dist-tag OIDC permission.
- acceptance:
  - "`bun test tools/scripts/package/npm-release.spec.ts --bail` proves lifecycle priority, version ordering, bootstrap exclusion and idempotent retry planning."
- review-state: delegated
- follow-up: f-f3b98c63

## acceptance

- `bun test tools/scripts/package/npm-release.spec.ts --bail` proves exact artifacts, conflict and bootstrap handling, and safe channels without writes.
- `bun run typecheck` and `bun run validate` pass and the pipeline has only narrowly scoped attach and npm write jobs.
- `bun test tools/scripts/package/npm-release.spec.ts --bail` proves lifecycle priority, version ordering, bootstrap exclusion and idempotent retry planning.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T22:01:03.535Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-171c4e8c-all/work"}
