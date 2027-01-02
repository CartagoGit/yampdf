---
id: x-a6ea09ce
title: "Adopt the exact certified published worker manifest for PHP mechanically"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T15:07:52.780Z
---

# x-a6ea09ce — Adopt the exact certified published worker manifest for PHP mechanically

## goal

Advance the PHP SDK worker pin only when a new certified core release is available, without manually editing versions or admitting general project-only version changes.

## why

PHP currently independently adopts core0.11.2 through project worker releasev0.27.0 while the project ships core0.14.1. Actual ordinary public PHP install resolves the wrong general project version and its old worker refuses default HTML. The independently versioned Composer alias and installed default-render qualification require a staged core release followed by an exact PHP worker adoption. php-worker-adoption.service already validates canonical manifest and exact annotated project/main/core identity but has no mechanical updater. GitHub public release v0.36.0 exposes worker-assets.json, worker-builds.json, SHA256SUMS and all eight worker assets with official SHA-256 digests, so adoption can verify metadata without downloading all binary targets; actual installed candidate proof verifies matching worker bytes.

## non-goals

- No external registry mutation, new repository, direct develop/main commit, manual version edit or automatic release promotion in this slice.
- Do not advance the PHP pin for an unrelated project release carrying the same core version, or admit a downgrade, arbitrary URL or unverified asset.

## slices

- global_gate: none

### S1 — Provide a verified idempotent PHP worker adoption command
- **Status**: review
- **Files**: `new:tools/scripts/release/engine/adopt-php-worker.script.ts`, `new:tools/scripts/release/engine/tests/adopt-php-worker.spec.ts`, `tools/scripts/release/engine/php-worker-adoption.service.ts`, `package.json`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Use the existing PHP manifest path/identity admission and worker manifest/build receipt contracts. Accept exact project tag, read official GitHub release metadata and only bounded manifest/build receipt/checksum files through existing gh tooling, verify release is public and all expected asset names, sizes and digests (including manifest/builds/checksum) agree with SHA256SUMS and complete build receipts, then admit canonical manifest against exact annotated main ancestry and tagged core. Dry-run is default and changes no tracked files. Explicit apply only in owned WIP checkout with clean manifest; write canonical content atomically, idempotent for same core (including later unrelated project tag), reject downgrade. Release Engine calculates PHP component version/core compatibility and generated constants from changed pin. Actual installed default-render candidate proof and subsequent release certification remain required before numeric Composer alias. Preserve compact receipt and clean scratch on all outcomes.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts --bail`; fixture exact core adoption, same-core project-only no-op, downgrade, mismatched tag/commit/core, invalid digest/checksum/build coverage, and failed apply leaves manifest unchanged. Run `bun run typecheck`, `bun run validate`, and actual read-only dry-run against already certified publicly available v0.36.0 assets, report no manifest mutation or publication."
- shipped-in: `ad7480efa457`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts --bail`; fixture exact core adoption, same-core project-only no-op, downgrade, mismatched tag/commit/core, invalid digest/checksum/build coverage, and failed apply leaves manifest unchanged. Run `bun run typecheck`, `bun run validate`, and actual read-only dry-run against already certified publicly available v0.36.0 assets, report no manifest mutation or publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":627065,"agent":"gpt-6.2-sol","at":"2026-12-20T15:08:18.957Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-a6ea09ce-all-G13/php-certified-worker-adoption","wallMs":627065}
