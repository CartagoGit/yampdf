---
id: c-a09334ea
title: "Prepare YamPdf 0.39.0 with independently qualified PHP 0.14.0 compatibility"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T20:12:16.236Z
---

# c-a09334ea — Prepare YamPdf 0.39.0 with independently qualified PHP 0.14.0 compatibility

## goal

Prepare mechanically computed pre-alpha release after exact PHP source compatibility changes, certify independent Composer alias using actual installed-default render, preserve all historical publication evidence, and prepare validated promotion to main.

## why

Public Packagist currently advertises PHP0.13.1 with PHP>=8.0. Developer manifest is >=7.4 and exact runtime compatibility matrix is underway. The read-only mechanical plan computes project0.39.0 and PHP0.14.0, with updated TS0.16.2 and carried component changes. A new qualified independent PHP version is required to make the lower floor visible publicly.

## non-goals

- No manual version edits, release stage change, tag rewriting, external registries beyond previously authorized npm OIDC and Packagist indexing, or production deployment.
- Do not claim PHP runtime support before the hosted matrix validates the actual candidate source and platform. Legacy PHP below7.4 is separate secure transport investigation.

## slices

- global_gate: none

### S1 — Regenerate exact version metadata and qualify the independent Composer package
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `composer.json`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/bindings/ts/CHANGELOG.md`, `apps/runner/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Read the exact committed target plan and use prepare.script.ts to generate all version and changelog changes. PHP worker manifest remains pinned to published v0.37.0 core0.15.0 unless mechanical plan identifies a required change. Commit prepared package metadata before running php-default-render-proof --allow-downloads --record; actual installed-default proof must match its root/nested Composer version and >=7.4 floor, actual worker/browser digests and A5/text oracle. Preserve existing receipts and require idempotent second prepare. Amend scope if mechanical plan includes other genuinely changed files. Exact hosted CI and runtime matrix evidence are required before promotion.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify independent PHP version and generated manifests, same lifecycle stage, historical receipts preserved."
  - "Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` and mechanically re-plan; require qualified exact Composer alias, second prepare idempotent, actual default A5 and qpdf/text/digest/cleanup proof."
  - "Run `bun run typecheck` and `bun run validate`, relevant release and PHP suites, independent review and exact hosted certification before promotion. Require the PHP runtime matrix on the corrected source, record actual lane results and do not claim unsupported legacy runtimes."
- shipped-in: `12a7aad2ed25`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts`; verify independent PHP version and generated manifests, same lifecycle stage, historical receipts preserved.
- Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` and mechanically re-plan; require qualified exact Composer alias, second prepare idempotent, actual default A5 and qpdf/text/digest/cleanup proof.
- Run `bun run typecheck` and `bun run validate`, relevant release and PHP suites, independent review and exact hosted certification before promotion. Require the PHP runtime matrix on the corrected source, record actual lane results and do not claim unsupported legacy runtimes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":1262000,"agent":"gpt-6.2-sol","at":"2026-12-20T20:12:29.599Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-a09334ea-all-G23/prepare-next-qualified-php-release","wallMs":2078000}
