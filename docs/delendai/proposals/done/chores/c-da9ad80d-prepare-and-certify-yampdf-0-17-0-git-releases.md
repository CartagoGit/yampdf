---
id: c-da9ad80d
title: "Prepare and certify YamPdf 0.17.0 Git releases"
kind: chore
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T02:49:18.313Z
shipped-in:
  - "99ffd9eab6a9c3ff797e4cde78320ffd38ed1e17"
  - "6afa3c80d475"
---

# c-da9ad80d — Prepare and certify YamPdf 0.17.0 Git releases

## goal

Publish a verified pre-alpha Git-only YamPdf 0.17.0 milestone with its mechanically planned component tags, linked GitHub Release notes and an exact develop receipt.

## why

The Release Engine rehearsal from detached ffe71592b38e8dfc1ca11a7096fcd86022b6a58b compared the existing v0.16.0 main release 7e239577ff03bd12ff50433d6a1089b6ae8170ec. It selected YamPdf 0.17.0 at pre-alpha and core 0.9.0, ts 0.10.0, python 0.10.0, php 0.9.0, go 0.1.6, dotnet 0.1.6, java 0.1.3, preview 0.4.0. The actual candidate is the latest certified integration tree after the hosted release-notes fixture repair under x-e275261c, with its versions and file delta recomputed by the engine. The rehearsal is evidence, not a candidate or permission to skip any hosted gate. Real preparation touched 20 generated changelog, manifest, lock, constant, compatibility and ledger paths. Dry run agreed with the real plan; repeat preparation reported no further changes and kept the tracked patch byte-identical. Local validation, TypeScript checking and compatibility checking passed. Registry publication and the last Git release receipt were unchanged. Rehearsal patch SHA-256: bf59680125544b65ef4c29d647dd9f69bce651e3d35c92ce2deb6a87e6f2dfed.

## non-goals

- Keep the milestone pre-alpha and current native support claims evidence-based.
- Publish Git tags and GitHub Release metadata only. Exclude release assets, package registries, production deployment and credit purchases.
- Preserve older tags and existing nonempty GitHub Releases. Keep release implementation and policy out of this release operation.

## slices

- global_gate: none

### S1 — Prepare the release manifest, changelogs and component matrix
- **Status**: done
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: e2e
- **Decisions**: Wait for the hosted release-notes synthetic fixture repair under x-e275261c and its successful exact hosted checks. Enter a scoped Delendai unit from current origin/develop, verify the release baseline on main and recompute the blocker-free plan. Require 0.17.0 pre-alpha and Preview 0.4.0, with component values taken from the plan rather than typed manually. Amend slice scope if the actual generated delta differs from the rehearsal. Use the existing Release Engine and keep dist outputs and evidence receipts in ignored local paths. Publish only the validated generated candidate through Delendai. Freeze other develop writers after integration until the promotion finishes. This slice is the only tracked writer of releases/state.json. Later re-enter a fresh generation of this same slice for the observed Git release receipt after S3. The first generation only prepares the candidate.
- acceptance:
  - "`bun run release:plan --json` records exact integration SHA and baseline, stage, per-component versions, publish order and no blockers. The actual plan includes the repaired fixture and keeps the milestone and Preview versions."
  - "`bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agrees with real preparation and leaves a clean checkout. `bun tools/scripts/release/engine/prepare.script.ts --json` updates only the scoped generated files, retains registry publication state and the previous Git release receipt, and yields an identical tracked patch with no further changes on retry."
  - "`bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail`, `bun run typecheck`, `bun run validate` and `bun tools/scripts/release/engine/compatibility.script.ts --check` pass. Validate local release archives with `bun run package:signing`, `bun run smoke` and `bun run smoke:signing` using the pinned local toolchain. Record checksums and test receipts for the exact prepared tree without uploading archives."
  - "`delendai work publish` lands the scoped validated unit through the protected route. Record exact origin/develop candidate and compare its tree with the validated source before any promotion."
- criterion-evidence: 3 fail tools/scripts/package/release-metadata.spec.ts @e2278be
- ledger: {"activeMs":245285,"agent":"gpt-6.2-sol","at":"2026-12-12T04:10:28.285Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-da9ad80d-S1-G2/record-v0-17-0-git-receipt","wallMs":245285}
- ledger: {"activeMs":49679,"agent":"gpt-6.2-sol","at":"2026-12-12T03:22:32.679Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-da9ad80d-S1/prepare-v0-17-0-pre-alpha","wallMs":1010679}
- shipped-in: `7005015dd0e3`
- criterion-evidence: 3 fail tools/scripts/package/release-metadata.spec.ts @e2278be
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 3 fail tools/scripts/package/release-metadata.spec.ts @e2278be
- criterion-evidence: 3 fail tools/scripts/package/release-metadata.spec.ts @e2278be
- review-log: approved by gpt-6-luna — verified at 99ffd9eab6a9, validate exit 0 and tests 128/128 claimed, no recorded run cited; acceptance 4/4: (1) Exact release plan and prepared source receipt: .cache/yampdf/release-candidates/v0.17.0/exact-preparation; exact candidate 7005015 was prepared from recorded … (2) Dry run matched real plan, prepared file set was scoped, retry changed no files and patch hashes were identical; registry publication and prior release receipt… (3) At prepared tree b8c92fd, release suites passed 128/128 with 675 expectations; typecheck, validate, compatibility, package signing, smoke and signing smoke pas… (4) Latest delivered anchor 99ffd9e is an origin/develop merge; its tree equals the exact validated S1 source plus S4 receipt in releases/state.json and the propos…

### S2 — Certify the exact candidate and promote it through main
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `docs/delendai/proposals/done/chores/c-da9ad80d-prepare-and-certify-yampdf-0-17-0-git-releases.md`
- **Gate**: e2e
- **Decisions**: Record evidence in this proposal without changing the existing workflow or entrypoints. Gate the release on a successful candidate push event and complete certification from that exact attempt before opening a develop-to-main promotion. Check the same head under the effective main rules, including the configured approval threshold. Stop on any failed, unknown, cancelled or pending check, any changed SHA, or any mismatch between certification and release plan.
- acceptance:
  - "`gh run list --workflow pr.yml --event push --branch develop --commit <candidate>` and `gh run view <push-run>` identify successful gate and ci on the exact candidate. `gh run download <push-run> --name yampdf-certification-v1-<attempt>` saves the exact certification artifact. Its candidateSha matches and every configured core, binding, Preview, MCP and offlinePlatform surface is covered."
  - "`bun run release open 0.17.0` uses the existing verified promotion route after all exact push evidence is present. `gh pr view <promotion>` shows exactly one develop-to-main PR with the frozen head. `gh pr checks <promotion>` and the linked pull_request workflow confirm independently successful exact gate and ci checks with valid all-surface evidence. `gh api repos/CartagoGit/yampdf/rules/branches/main` records the effective checks and approval threshold. `gh pr view <promotion> --json reviewDecision,reviews,mergeStateStatus,headRefOid` confirms the PR satisfies those rules and retains the exact candidate SHA."
  - "`gh pr merge <promotion> --merge --match-head-commit <candidate>` is authorized after the exact promotion checks pass and the configured approval threshold is satisfied. `git ls-remote origin refs/heads/main` agrees with the exact PR merge commit, and `git rev-parse <main-merge>^{tree}` matches the protected candidate tree before any tags."
- shipped-in: `6afa3c80d475`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 6afa3c80d475, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 3/3: (1) Exact candidate push 48924798031 at 7005015 succeeded; push artifact 48924798031.1 matches candidateSha 7005015 and covers bindings, core, MCP, offlinePlatform… (2) PR #41 was the single develop-to-main promotion with frozen head 7005015. Exact PR run 48926416074 attempt 2 passed and covered all five surfaces. Main rules r… (3) Protected PR #41 merged to 2e12de5; live main ref matches merge and its tree equals candidate tree 2c2275c. Exact source records are in review-swarm/release-hi…

### S3 — Publish exact annotated Git tags and reciprocal release metadata
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `docs/delendai/proposals/done/chores/c-da9ad80d-prepare-and-certify-yampdf-0-17-0-git-releases.md`
- **Gate**: e2e
- **Decisions**: Use the exact existing tagged release tooling with no source edits. Derive tag names and note bodies from the main merge plan, matrix and changelogs. Require annotation and one GitHub Release per changed project or component tag. Verify all releases point at the same certified main commit, include the appropriate links to the project release and component releases, and carry source links and nonempty notes. Retain prior metadata without alteration.
- acceptance:
  - "`bun run release finish 0.17.0` rechecks the approved exact promotion and writes only Git tags and GitHub Release metadata. `git ls-remote --tags origin` and `git for-each-ref refs/tags` confirm the project and mechanically planned component tags are annotated and peel to the verified main merge SHA."
  - "`gh release view <tag> --json tagName,body,url,assets` proves one nonempty release for each tag. The project release links every component in the release matrix, component releases link back to v0.17.0, and no assets are uploaded. An exact retry is idempotent and existing nonempty notes and tag objects keep their contents."
- shipped-in: `6afa3c80d475`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 6afa3c80d475, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 2/2: (1) Independently checked all nine local annotated tag refs and live origin tag objects; each peels to protected main merge 2e12de5. Recorded tag objects match rel… (2) Independently queried all nine live GitHub releases: all have nonempty notes, correct tag URLs, zero assets; project release links all eight components and eve…

### S4 — Rehydrate develop and reconcile the Git release receipt
- **Status**: done
- **DependsOn**: [S1, S3]
- **Files**: `docs/delendai/proposals/done/chores/c-da9ad80d-prepare-and-certify-yampdf-0-17-0-git-releases.md`
- **Gate**: type
- **Decisions**: Use the existing record entrypoint without source edits. Rehydrate only after tags and release metadata verify. Use the configured certified Delendai follow route when available. Otherwise enter a fresh generation of the ledger-owning S1 unit containing the main merge using a permitted fast-forward inside that unit. Use the canonical record engine there to change only the Git release receipt. Keep registry publication state unchanged and land the verified receipt through the protected route. This slice verifies rehydration and the delivered receipt; it does not claim a second write scope on releases/state.json. Retire only merged temporary refs and worktrees.
- acceptance:
  - "`delendai release follow` uses only the configured protected route when available. Otherwise a fresh scoped generation of S1 includes the exact main merge before the receipt applies. `bun tools/scripts/release/engine/record.script.ts --revision=<main-merge> --tag=v0.17.0` records the release and exact component matrix, changes only releases/state.json and produces an identical diff on retry."
  - "`bun run validate` and `delendai work publish` verify and land the scoped receipt from the fresh S1 generation. `git merge-base --is-ancestor <main-merge> origin/develop` exits 0 and `git status --porcelain` is empty after following the protected result. Check ledger values and confirm no registry publication, open stale promotion, or unreconciled merged release WIP."
- shipped-in: `6afa3c80d475`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 99ffd9eab6a9, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 2/2: (1) Release follow route was not available; used documented fresh S1 generation 2 after main merge 2e12de5 was present. Record commit e2278 changed only releases/s… (2) Fresh S1 receipt was validated and delivered through canonical protected work deliver, landing at 99ffd9e. Exact main merge is ancestor of origin/develop; curr…

## acceptance

- `bun run release:plan --json` records exact integration SHA and baseline, stage, per-component versions, publish order and no blockers. The actual plan includes the repaired fixture and keeps the milestone and Preview versions.
- `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` agrees with real preparation and leaves a clean checkout. `bun tools/scripts/release/engine/prepare.script.ts --json` updates only the scoped generated files, retains registry publication state and the previous Git release receipt, and yields an identical tracked patch with no further changes on retry.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail`, `bun run typecheck`, `bun run validate` and `bun tools/scripts/release/engine/compatibility.script.ts --check` pass. Validate local release archives with `bun run package:signing`, `bun run smoke` and `bun run smoke:signing` using the pinned local toolchain. Record checksums and test receipts for the exact prepared tree without uploading archives.
- `delendai work publish` lands the scoped validated unit through the protected route. Record exact origin/develop candidate and compare its tree with the validated source before any promotion.
- `gh run list --workflow pr.yml --event push --branch develop --commit <candidate>` and `gh run view <push-run>` identify successful gate and ci on the exact candidate. `gh run download <push-run> --name yampdf-certification-v1-<attempt>` saves the exact certification artifact. Its candidateSha matches and every configured core, binding, Preview, MCP and offlinePlatform surface is covered.
- `bun run release open 0.17.0` uses the existing verified promotion route after all exact push evidence is present. `gh pr view <promotion>` shows exactly one develop-to-main PR with the frozen head. `gh pr checks <promotion>` and the linked pull_request workflow confirm independently successful exact gate and ci checks with valid all-surface evidence. `gh api repos/CartagoGit/yampdf/rules/branches/main` records the effective checks and approval threshold. `gh pr view <promotion> --json reviewDecision,reviews,mergeStateStatus,headRefOid` confirms the PR satisfies those rules and retains the exact candidate SHA.
- `gh pr merge <promotion> --merge --match-head-commit <candidate>` is authorized after the exact promotion checks pass and the configured approval threshold is satisfied. `git ls-remote origin refs/heads/main` agrees with the exact PR merge commit, and `git rev-parse <main-merge>^{tree}` matches the protected candidate tree before any tags.
- `bun run release finish 0.17.0` rechecks the approved exact promotion and writes only Git tags and GitHub Release metadata. `git ls-remote --tags origin` and `git for-each-ref refs/tags` confirm the project and mechanically planned component tags are annotated and peel to the verified main merge SHA.
- `gh release view <tag> --json tagName,body,url,assets` proves one nonempty release for each tag. The project release links every component in the release matrix, component releases link back to v0.17.0, and no assets are uploaded. An exact retry is idempotent and existing nonempty notes and tag objects keep their contents.
- `delendai release follow` uses only the configured protected route when available. Otherwise a fresh scoped generation of S1 includes the exact main merge before the receipt applies. `bun tools/scripts/release/engine/record.script.ts --revision=<main-merge> --tag=v0.17.0` records the release and exact component matrix, changes only releases/state.json and produces an identical diff on retry.
- `bun run validate` and `delendai work publish` verify and land the scoped receipt from the fresh S1 generation. `git merge-base --is-ancestor <main-merge> origin/develop` exits 0 and `git status --porcelain` is empty after following the protected result. Check ledger values and confirm no registry publication, open stale promotion, or unreconciled merged release WIP.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T02:49:23.942Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-da9ad80d-all/plan-v0-17-0-git-release"}

## Observed release evidence

S1 was mechanically prepared from the certified integration baseline. The 20-file candidate patch was identical on retry. Its project version was 0.17.0 pre-alpha and the version matrix named Core 0.9.0, TypeScript and Python 0.10.0, PHP 0.9.0, Go and .NET 0.1.6, Java 0.1.3, and Preview 0.4.0. The archive, signing, install and MCP checks passed locally. The prepared delivery was 7005015dd0e3ed9d2e24740fd2efeed073444eec.

S2 used separate hosted push and pull-request certification. The push passed its gate and aggregate checks, with evidence for core, bindings, Preview, MCP and offlinePlatform. The first PR attempt failed one named TypeScript worker-cancellation test in worker parity; the same source passed that suite on the dedicated step. A retry of the failed jobs passed and retained the successful prerequisites. GitHub tested the synthetic merge f90ffaa424d7eca28ffbe187d6ff43e95e7e9919; both parents and its complete tree were checked against the exact release base and prepared head. Main ruleset 28683892 required the gate and ci checks with zero reviewer approvals. PR 41 recorded no review decision and no reviews. The protected promotion merged at 2e12de5d6ebabf903e02664cb0c80dd47dbe84ad with the same certified tree. [Push certification](https://github.com/CartagoGit/yampdf/actions/runs/48924798031) · [PR certification attempt 2](https://github.com/CartagoGit/yampdf/actions/runs/48926416074/attempts/2) · [Protected promotion](https://github.com/CartagoGit/yampdf/pull/41)

S3 produced nine annotated tags that peel to the same main merge and nine corresponding GitHub Releases. Each annotation and release included nonempty notes. The project linked to the eight component releases and each component linked back. No release carried binary assets. A second exact finish produced identical annotation object IDs and GitHub release metadata digests for all nine, plus the preceding project and Preview releases. [Project release and complete component matrix](https://github.com/CartagoGit/yampdf/releases/tag/v0.17.0) · [Preview 0.4.0](https://github.com/CartagoGit/yampdf/releases/tag/preview/v0.4.0)

S4 used the documented owned S1 generation after the Git release verified. The unit fast-forwarded to the main release and the record engine changed only releases/state.json. Running it again produced the same patch. The registry publication state and carried component versions remained unchanged. The fully validated receipt landed at 99ffd9eab6a9c3ff797e4cde78320ffd38ed1e17, with the main merge in develop ancestry. The protected promotion is merged and the preparation and receipt work refs were retired after containment. [Reconciled release receipt](https://github.com/CartagoGit/yampdf/commit/99ffd9eab6a9c3ff797e4cde78320ffd38ed1e17)
