---
id: x-da67bb41
title: "Adopt the certified managed-renderer worker and qualify the independent PHP Composer release"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T17:06:59.170Z
---

# x-da67bb41 — Adopt the certified managed-renderer worker and qualify the independent PHP Composer release

## goal

Publish the independently versioned PHP SDK from this monorepo with a verified ordinary Composer HTML render using the actual certified published worker.

## why

Git release v0.37.0 main b72554881b4195fcd31a447a7d772cb56bccf6d9 contains the first-use renderer and certified cross-platform native targets. PHP primary Git release0.13.0 still pins old core0.11.2 and correctly deferred its numeric Composer alias. Existing Packagist has twelve wrong general versions. Adopt the exact published worker and generate the PHP candidate version mechanically; qualify before any public numeric alias. Local preparation may run while npm OIDC finishes, but no public claim or soft deletion until both real public consumers pass.

## non-goals

- Do not publish to any other registry or deploy production. Do not edit version numbers manually, change Git tag identities, fake public availability, bypass the existing Composer proof gate or remove historical reservations.
- Do not alter historical public npm or PHP receipts, modify native release assets or use an extra PHP repository.

## slices

- global_gate: none

### S1 — Adopt official worker and qualify the exact PHP package candidate
- **Status**: review
- **Files**: `product/yampdf/bindings/php/src/worker-assets.json`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/php/CHANGELOG.md`, `composer.json`, `CHANGELOG.md`, `package.json`, `releases/compatibility.json`, `releases/state.json`, `apps/downloads/CHANGELOG.md`, `tools/scripts/package/php-default-render-proof.script.ts`, `tools/scripts/package/php-default-render-proof.spec.ts`
- **Gate**: type
- **Decisions**: Use existing release:adopt-php-worker dry-run then apply exact v0.37.0 certified asset manifest with all eight targets and worker build checks. Commit the admitted PHP worker pin before deriving the independent PHP version with the release engine. Inspect final deterministic plan; amend scope before generating any additional genuinely changed components. Run prepare twice, commit exact package candidate, then measure the ordinary private Composer installation from exact Git archive with verified published worker and cold managed browser using php-default-render-proof --record. Record only validated receipt, rerun plan to prove qualified numeric alias. Preserve all history and no public claim. Certify the next project release on exact candidate and verify OIDC npm separately before numeric alias promotion; public exact Composer/default render and subsequent historic cleanup are separate measured steps.
- acceptance:
  - "Run `bun run release:adopt-php-worker --tag=v0.37.0` and `bun run release:adopt-php-worker --tag=v0.37.0 --apply` in owned unit; verify all eight official worker assets, checksums and annotated main tag, no downgrade."
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts` twice after committed adoption; prove root and nested PHP versions match the independent computed bump, existing public receipts unchanged, and generated diff stable."
  - "Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` on exact committed prepared package; require actual ordinary Composer install with default one-page A5 HTML/qpdf/text, worker and browser digest, no override or orphan. Commit evidence, rerun plan and prove Composer alias qualified for exact new PHP version."
  - "Run `bun test tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/package/php-default-render-proof.spec.ts --bail`, `bun run typecheck`, `bun run validate`. Require independent review and exact hosted certification before promotion."
- ledger: {"activeMs":723666,"agent":"gpt-6.2-sol","at":"2026-12-20T17:32:23.666Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-da67bb41-S1-G17/php-adopt-certified-worker","wallMs":723666}
- shipped-in: `b86437779c35`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run release:adopt-php-worker --tag=v0.37.0` and `bun run release:adopt-php-worker --tag=v0.37.0 --apply` in owned unit; verify all eight official worker assets, checksums and annotated main tag, no downgrade.
- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts` twice after committed adoption; prove root and nested PHP versions match the independent computed bump, existing public receipts unchanged, and generated diff stable.
- Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` on exact committed prepared package; require actual ordinary Composer install with default one-page A5 HTML/qpdf/text, worker and browser digest, no override or orphan. Commit evidence, rerun plan and prove Composer alias qualified for exact new PHP version.
- Run `bun test tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/package/php-default-render-proof.spec.ts --bail`, `bun run typecheck`, `bun run validate`. Require independent review and exact hosted certification before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T17:07:17.603Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-da67bb41-all-G16/php-adopt-certified-worker-and-qualify-composer"}
