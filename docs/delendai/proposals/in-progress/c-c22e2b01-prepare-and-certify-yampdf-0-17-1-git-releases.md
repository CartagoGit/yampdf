---
id: c-c22e2b01
title: "Prepare and certify YamPdf 0.17.1 Git releases"
kind: chore
status: in-progress
type: proposal
track: distribution
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T07:03:57.943Z
---

# c-c22e2b01 — Prepare and certify YamPdf 0.17.1 Git releases

## goal

Publish a certified pre-alpha Git patch with its mechanically planned component versions, linked GitHub Release notes and an exact develop receipt.

## why

The pending patch includes the verifier drain fix, bounded Sass staging, Preview recovery and canonical version reporting. The Release Engine plan from 95601ae3 selects YamPdf 0.17.1 and Preview 0.4.1. Exact latest candidate and all-surface evidence gate promotion.

## non-goals

- Keep the existing lifecycle stage and native support claims.
- Limit publication to Git tags and GitHub Release metadata.
- Preserve older tag objects and nonempty release notes.

## slices

- global_gate: none

### S1 — Prepare the version matrix and changelogs mechanically
- **Status**: pending
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: e2e
- **Decisions**: Use the current Release Engine and active registry. Check actual changed paths against the reviewed scope and record exact local package smoke evidence.
- acceptance:
  - "`bun run release:plan --json` identifies the exact base, project and component versions and an empty blocker list."
  - "`bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` reproduces the real plan; two real preparations produce identical changes and retain registry history."
  - "`bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail`, `bun run typecheck`, `bun run validate` and the compatibility check pass. `bun run package:signing`, `bun run smoke` and `bun run smoke:signing` provide local archive validation."
  - "`delendai work publish` lands the scoped, certified version changes on develop."
- shipped-in: `d74679c182d9`

### S2 — Certify the exact candidate and promote it through main
- **Status**: pending
- **DependsOn**: [S1]
- **Files**: `docs/delendai/proposals/in-progress/c-c22e2b01-prepare-and-certify-yampdf-0-17-1-git-releases.md`
- **Gate**: e2e
- **Decisions**: Use existing protection and promotion routes. Verify all covered surfaces for the exact develop push and the exact promotion checks before merging an unchanged head.
- acceptance:
  - "`gh run view <push-run>` and `gh run download <push-run> --name yampdf-certification-v1-<attempt>` confirm success and complete all-surface evidence for the exact origin/develop candidate."
  - "`bun run release open 0.17.1` opens the protected promotion. `gh pr checks <promotion>` confirms the required exact CI and gate. `gh pr merge <promotion> --merge --match-head-commit <candidate>` lands only the verified head."
- shipped-in: `352beff3efb5`

### S3 — Publish annotated tags and linked release metadata
- **Status**: pending
- **DependsOn**: [S2]
- **Files**: `tools/scripts/release/engine/tag.script.ts`, `tools/scripts/release/engine/release-notes.service.ts`, `tools/scripts/release/engine/release-publication.service.ts`
- **Gate**: e2e
- **Decisions**: Use the existing Git-only release command and verify every tag points at the exact promoted main commit. Check reciprocal navigation and repeat safety.
- acceptance:
  - "`bun run release finish 0.17.1` publishes the planned annotated tags and release notes after exact validation."
  - "`gh release view <tag> --json tagName,body,url,assets` and `git ls-remote --tags origin` verify nonempty reciprocal metadata, zero assets, the intended tagged revision and an idempotent retry."

### S4 — Rehydrate develop and reconcile the Git release receipt
- **Status**: pending
- **DependsOn**: [S3, S1]
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Record the exact promoted Git tag through the existing Release Engine; check that a retry preserves the bytes and leaves all registry-published state unchanged.
- acceptance:
  - "`bun tools/scripts/release/engine/record.script.ts` records the release receipt through an owned, certified DelendAI unit. `bun run validate` passes and develop includes the promoted revision."
- ledger: {"activeMs":73640,"agent":"gpt-6.2-sol","at":"2026-12-12T08:10:14.640Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-c22e2b01-S4/prepare-and-certify-yampdf-0-17-1-git-releases","wallMs":73640}
- shipped-in: `28f0734af7e1`

## acceptance

- `bun run release:plan --json` identifies the exact base, project and component versions and an empty blocker list.
- `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` reproduces the real plan; two real preparations produce identical changes and retain registry history.
- `bun test tools/scripts/release/engine/tests/ tools/scripts/package/release-metadata.spec.ts --bail`, `bun run typecheck`, `bun run validate` and the compatibility check pass. `bun run package:signing`, `bun run smoke` and `bun run smoke:signing` provide local archive validation.
- `delendai work publish` lands the scoped, certified version changes on develop.
- `gh run view <push-run>` and `gh run download <push-run> --name yampdf-certification-v1-<attempt>` confirm success and complete all-surface evidence for the exact origin/develop candidate.
- `bun run release open 0.17.1` opens the protected promotion. `gh pr checks <promotion>` confirms the required exact CI and gate. `gh pr merge <promotion> --merge --match-head-commit <candidate>` lands only the verified head.
- `bun run release finish 0.17.1` publishes the planned annotated tags and release notes after exact validation.
- `gh release view <tag> --json tagName,body,url,assets` and `git ls-remote --tags origin` verify nonempty reciprocal metadata, zero assets, the intended tagged revision and an idempotent retry.
- `bun tools/scripts/release/engine/record.script.ts` records the release receipt through an owned, certified DelendAI unit. `bun run validate` passes and develop includes the promoted revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T07:04:02.726Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-c22e2b01-all-G9/work"}
