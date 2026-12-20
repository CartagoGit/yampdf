---
id: f-5bbe2d85
title: "Prepare exact publisher onboarding and dry-run entry points for remaining registries"
kind: feat
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T10:26:34.097Z
---

# f-5bbe2d85 — Prepare exact publisher onboarding and dry-run entry points for remaining registries

## goal

Enable the owner to configure each future package registry from a precise reusable, single-repository publication workflow and rehearse the exact package candidate before any separate registry authorization.

## why

Registry candidate staging already builds verified Python, Rust, PHP, Go, .NET and Java artifacts, but distribution documentation still says 'approved workflow filename when available' for PyPI/crates/NuGet and only the npm publishing workflow exists. The owner needs exact field values and a terminal entry point, while current authorization remains npm only. Prepare provider-specific onboarding, a common verified candidate plan, and dormant explicit publication routes without executing them. Official provider requirements checked against PyPI trusted publishers, crates.io Trusted Publishing, NuGet Trusted Publishing, and Sonatype Central token/GPG requirements.

## non-goals

- Do not publish to any non-npm registry, submit a package/account, create a token, change repository environment protection, deploy production or charge credits. No automatic dispatch of non-npm workflows from the current release lifecycle.
- Do not introduce a mirror repository or change normal Composer install; Packagist remains root monorepo indexing and Go uses its nested Git module tag. No secret values in repository or logs; do not claim a package publicly distributed until its actual verified receipt exists.

## slices

- global_gate: none

### S1 — Declare one exact registry onboarding and verified candidate publication plan
- **Status**: review
- **Files**: `releases/distribution.json`, `new:tools/scripts/package/registry-publication-plan.script.ts`, `new:tools/scripts/package/registry-publication-plan.spec.ts`, `docs/distribution.md`, `package.json`, `libs/package-downloads/downloads.registry.ts`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Extend existing distribution catalog with prospective publisher identity, workflow filename/environment and credential kind. Keep current authorization and actual distribution status distinct; only npm active. Exact proposed conventional filenames publish-pypi.yml, publish-crates.yml, publish-nuget.yml, publish-maven.yml match existing intended environments, verify actual workflow names before user setup instructions claim readiness. Use existing candidate provenance/receipt verification and exact component/project tag/promotion, shared CLI command defaults to read-only dry-run and displays provider fields and exact archive receipt. No new toolbox image or account. Describe first-time PyPI pending OIDC, crates initial owner bootstrap then trusted publishing, NuGet trusted policy including package pattern, Maven namespace and owner-approved PGP/token, Composer root one-time submit and no workflow token, Go nested Git path. Use official provider documentation links near instructions and {{shellEnvs}} if local credentials relevant; provide exact UI field names from shared catalog and current setup status without hardcoding package versions or secret values. Keep .NET/Java Git-only actual identity until separately qualified and authorized, distinguish candidate format from published package.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-publication-plan.spec.ts tools/scripts/package/registry-candidate.spec.ts apps/docs/tests/distribution.spec.ts --bail`; prove exact provider field and archive plan, incorrect tag/promotion/receipt rejection, read-only dry-run with no auth/publish commands, current authorization only npm, Composer root package and Go nested tag. Run `bun run typecheck` and `bun run validate`."
- ledger: {"activeMs":1604307,"agent":"gpt-6.2-sol","at":"2026-12-20T19:23:48.307Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-5bbe2d85-S1/prepare-exact-publisher-onboarding-and-dry-run","wallMs":30895307}
- shipped-in: `2a5875a74979`
- review-state: in_review
- review-implementer: gpt-6.1-sol

### S2 — Prepare dormant provider-specific publisher workflows and credential-free release rehearsals
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `new:.github/workflows/publish-pypi.yml`, `new:.github/workflows/publish-crates.yml`, `new:.github/workflows/publish-nuget.yml`, `new:.github/workflows/publish-maven.yml`, `new:.github/workflows/registry-publication-common.yml`, `tools/scripts/ci/workflows.script.ts`, `new:tools/scripts/package/registry-publication-workflows.spec.ts`, `new:tools/scripts/package/registry-publication-rehearsal.script.ts`
- **Gate**: e2e
- **Decisions**: Reuse existing registry-candidate workflow and common exact certified tag/receipt/consumer proof before any auth. Thin provider entrypoints with explicit main-only workflow_dispatch, status disabled until owner separately authorizes each registry; no push/tag/PR trigger and no current dispatch. Rehearsal default and CI prove no credential request or publish path; verify provider-specific OIDC and PGP requirements against current primary docs. Separate least-privilege auth/write job only when authorized provider plan authorizes the exact release and its guarded environment; immutable archive/checksum and provenance, retry detects already-published exact version without mutable overwrite. Maven owner signature differs from disposable rehearsal; do not sign with fixtures in actual publishing. Preserve npm existing automatic path and single-package worker artifact architecture. Keep external workflow action pins aligned with project policy, no new tooling images. No secret or token setup/reading during rehearsal. Current owner authorization is rehearsal only: define no active registry write/auth job and no OIDC permission or registry secrets in this slice. Provider entry workflows reserve the exact configured trusted-publisher filename/environment, main-only manual invocation and fixed component; shared reusable workflow is exclusively candidate verification/rehearsal, so future OIDC authentication must live in its provider entry workflow to preserve identity. Reuse existing registry-candidate workflow and planRegistryPublication/verifyRegistryReceipt admission instead of duplicating tag/promotion/archive/consumer checks. Add one import-safe TypeScript rehearsal helper to run provider metadata checks (Twine strict for PyPI, crate manifest, NuGet nuspec, Maven coordinate/signature inventory) in the existing toolbox with network none, env-i, fresh private HOME and read-only immutable archive copies. No second image, no credentials or real endpoints. Distinguish rehearsal-only Maven fixture signatures from owner PGP signing; future authorization/isolated write jobs require separate reviewed source and actual provider configuration. Official PyPI pending publisher does not reserve a name until first use. Sources verified2026-12-20: PyPI using/adding/creating trusted publisher docs; Rust crates trusted publishing docs/RustBlog; NuGet trusted publishing; Sonatype requirements/token API. Context7 quota exhausted, official docs used directly.
- acceptance:
  - "Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`. Prove every non-npm route is dormant/read-only by default and cannot request registry-auth/write or publish unauthorized, exact candidate proof required, valid provider-specific dry-run plan, no secrets. Rehearse all available actual candidate archives using the existing network-disabled toolbox/local mock publisher; do not dispatch a publishing workflow or contact a write endpoint."
- ledger: {"activeMs":138402,"agent":"gpt-6.1-sol","at":"2026-12-20T20:37:51.402Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.1-sol/f-5bbe2d85-S2-G2/dormant-registry-publisher-rehearsals","wallMs":2151402}
- shipped-in: `8057e8d83eb6`
- review-state: in_review
- review-implementer: gpt-6.1-sol

## acceptance

- Run `bun test tools/scripts/package/registry-publication-plan.spec.ts tools/scripts/package/registry-candidate.spec.ts apps/docs/tests/distribution.spec.ts --bail`; prove exact provider field and archive plan, incorrect tag/promotion/receipt rejection, read-only dry-run with no auth/publish commands, current authorization only npm, Composer root package and Go nested tag. Run `bun run typecheck` and `bun run validate`.
- Run `bun test tools/scripts/package/registry-publication-workflows.spec.ts tools/scripts/package/registry-candidate.spec.ts --bail`, `bun tools/scripts/ci/workflows.script.ts`, `bun run typecheck`, `bun run validate`. Prove every non-npm route is dormant/read-only by default and cannot request registry-auth/write or publish unauthorized, exact candidate proof required, valid provider-specific dry-run plan, no secrets. Rehearse all available actual candidate archives using the existing network-disabled toolbox/local mock publisher; do not dispatch a publishing workflow or contact a write endpoint.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T10:26:40.109Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-5bbe2d85-all-G4/work"}
