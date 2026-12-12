---
id: c-a62bc7a3
title: "Prepare and certify YamPdf 0.17.2 Git releases"
kind: chore
status: retired
type: proposal
track: distribution
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T10:17:01.005Z
---

# c-a62bc7a3 — Prepare and certify YamPdf 0.17.2 Git releases

## goal

Prepare and certify the pre-alpha YamPdf 0.17.2 patch with its mechanically planned component versions, linked GitHub Release metadata, and exact develop receipt.

## why

The Release Engine at 16ad0d3e selects YamPdf 0.17.2 and Preview 0.4.2, with a Core 0.9.2 patch and matching adopter versions. The release includes the effective PDF version fixes, hosted native Preview qualification, and saved engine and Preview reliability changes. Freeze the complete mechanically prepared tree so CI certifies one exact candidate.

## non-goals

- Limit publication to Git tags and GitHub Release metadata. Exclude registries, uploaded release assets, binaries, and deployments.
- Keep the existing lifecycle stage and recorded native support claims.
- Preserve older tag objects and nonempty release notes.

## slices

- global_gate: none

### S1 — Prepare the version matrix and changelogs mechanically
- **Status**: pending
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: e2e
- **Decisions**: Use the Release Engine and active registry in an owned worktree. Bundle all generated candidate files in one delivery and check the actual changed paths against the reviewed scope. Record exact preparation, validation, and local archive evidence.
- acceptance:
  - "`bun run release:plan --json` identifies the exact base, project and component versions and an empty blocker list."
  - "`bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` reproduces the real plan; two real preparations produce identical changes and retain registry history."
  - "`bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail`, `bun run typecheck`, `bun run validate` and the compatibility check pass. `bun run package` and `bun run smoke` provide local archive validation."
  - "`delendai work publish` lands the scoped, certified version changes on develop."

### S2 — Certify the exact candidate and promote it through main
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `docs/delendai/proposals/in-progress/c-a62bc7a3-prepare-and-certify-yampdf-0-17-2-git-releases.md`
- **Gate**: e2e
- **Decisions**: Use the protected existing promotion route and a single exact prepared develop tree. Verify all covered surfaces for the exact develop push and exact PR checks before merging an unchanged head. Avoid candidate changes while certification runs.
- acceptance:
  - "`gh run view <push-run>` and `gh run download <push-run> --name yampdf-certification-v1-<attempt>` confirm success and complete all-surface evidence for the exact origin/develop candidate."
  - "`bun run release open 0.17.2` opens the protected promotion. `gh pr checks <promotion>` confirms the required exact CI and gate. `gh pr merge <promotion> --merge --match-head-commit <candidate>` lands only the verified head."

### S3 — Publish annotated tags and linked release metadata
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/release-publication.service.ts`
- **Gate**: e2e
- **Decisions**: Use the existing Git-only release command. Verify every tag points at the exact promoted main commit, reciprocal navigation and repeat safety, and zero assets.
- acceptance:
  - "`bun run release finish 0.17.2` publishes the planned annotated tags and GitHub Release notes after exact validation."
  - "`gh release view <tag> --json tagName,body,url,assets` and `git ls-remote --tags origin` verify nonempty reciprocal metadata, zero assets, the intended tagged revision, and an idempotent retry."

### S4 — Rehydrate develop and reconcile the Git release receipt
- **Status**: pending
- **DependsOn**: [S3, S1]
- **Files**: `tools/scripts/release/engine/record.script.ts`
- **Gate**: type
- **Decisions**: Use the configured release follow route or a certified Delendai work unit when no route exists. Record the exact Git tag and preserve registry-published state. After S1 is delivered, amend the S4 write scope to the generated release ledger before recording the Git receipt.
- acceptance:
  - "`bun tools/scripts/release/engine/record.script.ts` records the release receipt through an owned, certified Delendai unit. `bun run validate` passes and develop includes the promoted revision."

## acceptance

- `bun run release:plan --json` identifies the exact base, project and component versions and an empty blocker list.
- `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` reproduces the real plan; two real preparations produce identical changes and retain registry history.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail`, `bun run typecheck`, `bun run validate` and the compatibility check pass. `bun run package` and `bun run smoke` provide local archive validation.
- `delendai work publish` lands the scoped, certified version changes on develop.
- `gh run view <push-run>` and `gh run download <push-run> --name yampdf-certification-v1-<attempt>` confirm success and complete all-surface evidence for the exact origin/develop candidate.
- `bun run release open 0.17.2` opens the protected promotion. `gh pr checks <promotion>` confirms the required exact CI and gate. `gh pr merge <promotion> --merge --match-head-commit <candidate>` lands only the verified head.
- `bun run release finish 0.17.2` publishes the planned annotated tags and GitHub Release notes after exact validation.
- `gh release view <tag> --json tagName,body,url,assets` and `git ls-remote --tags origin` verify nonempty reciprocal metadata, zero assets, the intended tagged revision, and an idempotent retry.
- `bun tools/scripts/release/engine/record.script.ts` records the release receipt through an owned, certified Delendai unit. `bun run validate` passes and develop includes the promoted revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T10:17:08.017Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-a62bc7a3-all/work"}
