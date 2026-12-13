---
id: c-354b6b85
title: "Prepare and certify YamPdf 0.18.0 Git releases"
kind: chore
status: in-progress
type: proposal
track: distribution
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T10:35:59.860Z
---

# c-354b6b85 — Prepare and certify YamPdf 0.18.0 Git releases

## goal

Prepare and certify the pre-alpha YamPdf 0.18.0 release with mechanically planned component patch versions, linked GitHub Release metadata, and the exact develop receipt.

## why

This release supersedes c-a62bc7a3, the unprepared 0.17.2 proposal. The existing project feature rule selects 0.18.0 once the governance evidence export (b6c2a420) is included in develop. The lifecycle remains pre-alpha. The Release Engine still computes component patch versions: Core and PHP 0.9.2, TypeScript and Python 0.10.2, Go and .NET 0.1.8, Java 0.1.5, and Preview 0.4.2. The release includes the PDF effective version and Preview qualification changes. Keep the final candidate tree exact through hosted certification and promotion.

## non-goals

- Limit publication to Git tags and GitHub Release metadata. Exclude registries, uploaded release assets, binaries, and deployments.
- Keep the existing lifecycle stage and recorded native support claims.
- Preserve older tag objects and nonempty release notes.
- Preserve the existing Release Engine policy and computed versioning.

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
- criterion-evidence: 3 fail tools/scripts/package/release-metadata.spec.ts @4a20506
- ledger: {"activeMs":411305,"agent":"gpt-6.2-sol","at":"2026-12-12T11:01:53.305Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-354b6b85-S1/prepare-and-certify-yampdf-0-18-0-git-releases","wallMs":1180305}
- shipped-in: `0ad1d215bdbb`

### S2 — Certify the exact candidate and promote it through main
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `docs/delendai/proposals/in-progress/c-354b6b85-prepare-and-certify-yampdf-0-18-0-git-releases.md`
- **Gate**: e2e
- **Decisions**: Use the protected existing promotion route and a single exact prepared develop tree. Verify all covered surfaces for the exact develop push and exact PR checks before merging an unchanged head. Avoid candidate changes while certification runs. Retain exact hosted Preview qualification and require complete candidate certification, including its qualified Preview surface, before promotion.
- acceptance:
  - "`gh run view <push-run>` and `gh run download <push-run> --name yampdf-certification-v1-<attempt>` confirm success and complete all-surface evidence for the exact origin/develop candidate. Preserve exact hosted Preview checks and their run receipts."
  - "`bun run release open 0.18.0` opens the protected promotion. `gh pr checks <promotion>` confirms the required exact CI and gate. `gh pr merge <promotion> --merge --match-head-commit <candidate>` lands only the verified head."

### S3 — Publish annotated tags and linked release metadata
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/release-publication.service.ts`
- **Gate**: e2e
- **Decisions**: Use the existing Git-only release command. Verify every tag points at the exact promoted main commit, reciprocal navigation and repeat safety, and zero assets.
- acceptance:
  - "`bun run release finish 0.18.0` publishes the planned annotated tags and GitHub Release notes after exact validation."
  - "`gh release view <tag> --json tagName,body,url,assets` and `git ls-remote --tags origin` verify nonempty reciprocal metadata, zero assets, the intended tagged revision, and an idempotent retry."

### S4 — Rehydrate develop and reconcile the Git release receipt
- **Status**: pending
- **DependsOn**: [S3, S1]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Use the configured release follow route or a certified Delendai work unit when no route exists. Record the exact Git tag and preserve registry-published state. After S1 is delivered, amend the S4 write scope to the generated release ledger before recording the Git receipt.
- acceptance:
  - "`bun tools/scripts/release/engine/record.script.ts` records the release receipt through an owned, certified Delendai unit. `bun run validate` passes and develop includes the promoted revision."
- ledger: {"activeMs":390000,"agent":"gpt-6.2-sol","at":"2026-12-12T12:00:57.845Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-354b6b85-S4/record-v0-18-0-git-receipt","wallMs":390000}

## acceptance

- `bun run release:plan --json` identifies the exact base, project and component versions and an empty blocker list.
- `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` reproduces the real plan; two real preparations produce identical changes and retain registry history.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail`, `bun run typecheck`, `bun run validate` and the compatibility check pass. `bun run package` and `bun run smoke` provide local archive validation.
- `delendai work publish` lands the scoped, certified version changes on develop.
- `gh run view <push-run>` and `gh run download <push-run> --name yampdf-certification-v1-<attempt>` confirm success and complete all-surface evidence for the exact origin/develop candidate. Preserve exact hosted Preview checks and their run receipts.
- `bun run release open 0.18.0` opens the protected promotion. `gh pr checks <promotion>` confirms the required exact CI and gate. `gh pr merge <promotion> --merge --match-head-commit <candidate>` lands only the verified head.
- `bun run release finish 0.18.0` publishes the planned annotated tags and GitHub Release notes after exact validation.
- `gh release view <tag> --json tagName,body,url,assets` and `git ls-remote --tags origin` verify nonempty reciprocal metadata, zero assets, the intended tagged revision, and an idempotent retry.
- `bun tools/scripts/release/engine/record.script.ts` records the release receipt through an owned, certified Delendai unit. `bun run validate` passes and develop includes the promoted revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T10:36:06.647Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-354b6b85-all/work"}
