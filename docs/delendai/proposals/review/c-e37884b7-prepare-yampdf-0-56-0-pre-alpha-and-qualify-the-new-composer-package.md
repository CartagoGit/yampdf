---
id: c-e37884b7
title: "Prepare YamPdf 0.56.0 pre-alpha and qualify the new Composer package"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T23:03:28.081Z
---

# c-e37884b7 — Prepare YamPdf 0.56.0 pre-alpha and qualify the new Composer package

## goal

Create the deterministic next pre-alpha candidate with independent versions, release notes, and exact private proof of the Composer package before a certified promotion.

## why

The neutral schema, ordered Python and TypeScript render results, Go and .NET HTML file inputs, and published PHP worker changed. The private release rehearsal validated the planned nine component versions and a cold ordinary Composer installation. The public alpha matrix still has unverified exact lanes.

## non-goals

- Changing the lifecycle to alpha, publishing registry packages during preparation, changing existing public receipts, replacing previous Git tags or deploying Pages.

## slices

- global_gate: none

### S1 — Generate and qualify the exact next pre-alpha candidate
- **Status**: pending
- **Files**: `CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `composer.json`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the Release Engine and its computed versions. Commit the generated candidate before recording its cold Composer proof. Preserve prior published versions and receipts. Check the prepared PHP package and official worker installation before any Composer alias.
- acceptance:
  - "Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json` twice. Verify project pre-alpha 0.56.0, nine independently computed component changes, and byte-identical preparation on retry before recording evidence."
  - "Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` on the committed prepared tree. Confirm Composer installs PHP 0.16.3, uses the verified v0.52.0 worker and passes a cold default HTML render with no override."
  - "Run `bun run release:compatibility --check`, `bun run validate` and `git diff --check`. Confirm existing public receipts and versions remain unchanged and the generated compatibility and notes agree."
- shipped-in: `17d3bd4e0b50`
- ledger: {"activeMs":143750,"agent":"gpt-6.2-sol","at":"2026-12-28T23:13:07.750Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-e37884b7-S1/prepare-yampdf-0-56-0-pre-alpha-and-qualify-the","wallMs":143750}

## acceptance

- Run `bun run release:plan --json` and `bun tools/scripts/release/engine/prepare.script.ts --json` twice. Verify project pre-alpha 0.56.0, nine independently computed component changes, and byte-identical preparation on retry before recording evidence.
- Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` on the committed prepared tree. Confirm Composer installs PHP 0.16.3, uses the verified v0.52.0 worker and passes a cold default HTML render with no override.
- Run `bun run release:compatibility --check`, `bun run validate` and `git diff --check`. Confirm existing public receipts and versions remain unchanged and the generated compatibility and notes agree.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T23:03:43.122Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-e37884b7-all-G4/prepare-next-prealpha-sdk-qualification"}
