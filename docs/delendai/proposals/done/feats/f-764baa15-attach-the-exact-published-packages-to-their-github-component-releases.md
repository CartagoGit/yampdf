---
id: f-764baa15
title: "Attach the exact published packages to their GitHub component releases"
kind: feat
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T02:04:54.894Z
shipped-in:
  - "9473d4b1662e40aedf8dd2feb6625ac120a4ae8d"
  - "5729ef8e9c71"
---

# f-764baa15 — Attach the exact published packages to their GitHub component releases

## goal

Archive each authorized, certified registry package with its versioned component release, reusing the exact upload bytes and published registry evidence.

## why

The public v0.21.0 project release has eight platform workers and their manifest, checksums and notices. The ts/v0.11.3 component release has no assets even though yampdf@0.11.3 is public. Staging currently retains the certified package as a temporary Actions artifact. The release asset is the durable reference the owner requested. GitHub documents up to 1,000 assets per release and a per-file limit strictly below 2 GiB (https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases). Its release asset API exposes the uploaded digest (https://docs.github.com/en/rest/releases/assets).

## non-goals

- Publishing to a new registry, rebuilding historical packages, duplicating package archives on the project release, committing binary archives to Git, or replacing existing release assets.

## slices

- global_gate: none

### S1 — Attach the certified npm tarball after confirming its registry integrity
- **Status**: done
- **Files**: `.github/workflows/publish-npm.yml`, `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-release.spec.ts`, `docs/distribution.md`, `docs/delendai/PROJECT-POLICY.md`
- **Gate**: type
- **Decisions**: Record the owner-requested narrow component archive attachment in the release policy before activating the attachment job. Reuse the existing registry candidate receipt and one tarball. Verify planned SHA-512 against public npm dist.integrity and the certified receipt, then attach those bytes and a component-specific checksum file to the exact ts/v tag. Reuse the worker manifest upload's existing asset digest comparison and no-overwrite behavior, with a paginated asset count check for the documented allowance. Place contents:write only in a dedicated attachment job with no id-token; preserve the separately protected npm OIDC job and skip bootstrap before the package is published. Resolve exact tagged commit and release identity before writes, keep matching assets on retry, fail on conflicts or when a required upload exceeds GitHub's limits, and check the returned asset digests. The project release already links its component releases. Never create a second archive for the same package version.
- acceptance:
  - "`bun test tools/scripts/package/npm-release.spec.ts --bail` proves exact registry and GitHub identities, matching upload bytes, conflicting and immutable release assets, idempotent retry, limits, and no side effects for bootstrap or digest mismatch."
  - "`bun run typecheck` and `bun run validate` exit 0. Review verifies that the attachment and the registry publication jobs keep distinct write permissions."
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @b4970b4
- ledger: {"activeMs":287817,"agent":"gpt-6.2-sol","at":"2026-12-14T02:27:00.817Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-764baa15-S1/attach-the-exact-published-packages-to-their","wallMs":962817}
- shipped-in: `7bf6f51ec858`
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @b4970b4
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @b4970b4
- criterion-evidence: 1 pass tools/scripts/package/npm-release.spec.ts @b4970b4
- review-log: approved by mai-code-2-flash — verified at 9473d4b1662e, validate exit 0 and tests 14/14 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact named command in G64 at shipped-in:14 pass /0 fail, exit0 (342 expect() calls) — the suite covers all six named behaviors: exact registry and Git… (2) bun run typecheck exit0 AND bun run validate exit0 (validate: PASS) in G64 at shipped-in9473d4b1662e. Review of .github/workflows/publish-npm.yml confirms the … — Gate type satisfied: acceptance tests green (14/14) plus zero-exit typecheck and validate. Both slice candidate commits verified ancestors of G64 HEAD. npm-release.spec covers the identities/bytes/assets/retry/limits/no-side-effects matrix the criterion names. Note: the follow-up line x-921f6b02 (reconcile version resolution and verify both publications in one green dispatch) remains the natural next slice for this track.

### S2 — Reuse the same release asset checks for future registry publishers
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `tools/scripts/package/registry-candidate.script.ts`, `tools/scripts/package/registry-candidate.spec.ts`, `tools/scripts/package/distribution-operator.script.ts`, `tools/scripts/package/distribution-operator.spec.ts`, `tools/scripts/package/npm-release.script.ts`, `tools/scripts/package/npm-worker-input.service.ts`, `tools/scripts/package/release-asset-plan.service.ts`, `docs/versioning.md`
- **Gate**: type
- **Decisions**: Use the existing component candidate and distribution inventory as the source for archive names, version tags and verified provenance. Share an attachment plan across packages and produce operator-readable receipts. Use fixture-only plans until each publisher has authorization and can prove the release matches the actual distributed archives. Keep any future DelendAI integration opt-in and reuse its helper once it offers the same certified identity and idempotence contract.
- acceptance:
  - "`bun test tools/scripts/package/distribution-operator.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail` proves that only receipt-backed archives are eligible, and that unconfigured publishers stop after preparing an offline plan."
  - "`bun run validate` and `bun run typecheck` exit 0."
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @92016b5
- ledger: {"activeMs":552282,"agent":"gpt-6-luna","at":"2026-12-14T10:17:59.282Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-764baa15-S2/attach-the-exact-published-packages-to-their","wallMs":552282}
- shipped-in: `5729ef8e9c71`
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @92016b5
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @92016b5
- criterion-evidence: 1 pass tools/scripts/package/distribution-operator.spec.ts @92016b5
- review-log: approved by mai-code-2-flash — verified at 5729ef8e9c71, validate exit 0 and tests 23/24 claimed, no recorded run cited; acceptance 2/2: (1) Ran the exact named command in G64 at shipped-in:23 pass /1 skip /0 fail, exit0 (65 expect() calls) — the eligibility tests prove only receipt-backed archives … (2) bun run validate PASS exit0 AND bun run typecheck exit0 in G64 at shipped-in5729ef8e9c71 — Gate type satisfied: acceptance tests23 pass /1 skip /0 fail plus zero-exit validate and typecheck. S2 candidate commit verified ancestor of G64 HEAD (after S1 approved in this unit). The slice touches the npm-release script and the two services (npm-worker-input, release-asset-plan) alongside the two new package scripts — all green under validate. The follow-up x-921f6b02 (reconcile version resolution and verify both publications in one green dispatch) should be the next slice on this track.

## acceptance

- `bun test tools/scripts/package/npm-release.spec.ts --bail` proves exact registry and GitHub identities, matching upload bytes, conflicting and immutable release assets, idempotent retry, limits, and no side effects for bootstrap or digest mismatch.
- `bun run typecheck` and `bun run validate` exit 0. Review verifies that the attachment and the registry publication jobs keep distinct write permissions.
- `bun test tools/scripts/package/distribution-operator.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail` proves that only receipt-backed archives are eligible, and that unconfigured publishers stop after preparing an offline plan.
- `bun run validate` and `bun run typecheck` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T02:05:00.165Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-764baa15-all-G2/work"}
