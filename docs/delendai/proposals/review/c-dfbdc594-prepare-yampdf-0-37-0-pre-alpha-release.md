---
id: c-dfbdc594
title: "Prepare YamPdf 0.37.0 pre-alpha release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T15:22:49.874Z
---

# c-dfbdc594 — Prepare YamPdf 0.37.0 pre-alpha release

## goal

Generate deterministic release manifests and changelogs for the managed first-use renderer and independently versioned packages; prepare the certified npm publication and PHP worker adoption.

## why

The previous public npm and Composer workers fail ordinary HTML rendering. Managed first-use now has an installed consumer proof, but macOS and Windows receipt-path correction must pass all five hosted platform jobs before the candidate is promoted. The PHP alias remains deferred until the newly published worker is adopted and the exact installed PHP default render passes. The provisional engine plan is pinned to source b5a73d70891b3d804aac8dfb5131206e4d0e82ce and must be recomputed at final develop.

## non-goals

- Do not publish direct registry packages or deploy other surfaces. Do not advance lifecycle or bypass certification. Preserve all prior receipts.

## slices

- global_gate: none

### S1 — Generate exact reviewed release candidate
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `composer.json`, `package.json`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Recompute final canonical plan mechanically and use its versions. Apply prepare twice and compare generated tree. Root Composer manifest version follows PHP only; no bare PHP alias before recorded exact installed default-render qualification. Freeze canonical changes during exact promotion verification.
- acceptance:
  - "Run `bun run release:plan --json` and verify no blockers, pre-alpha lifecycle and independently determined component versions."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts` twice and compare complete generated diff; verify root Composer and nested PHP versions match and prior publication receipts are intact."
  - "Run `bun run validate`, `bun run typecheck`, `bun test tools/scripts/release/engine/tests --bail`; require exact relevant native-consumer and PR certification before release open."
- shipped-in: `7ca49e69fcee`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run release:plan --json` and verify no blockers, pre-alpha lifecycle and independently determined component versions.
- Run `bun tools/scripts/release/engine/prepare.script.ts` twice and compare complete generated diff; verify root Composer and nested PHP versions match and prior publication receipts are intact.
- Run `bun run validate`, `bun run typecheck`, `bun test tools/scripts/release/engine/tests --bail`; require exact relevant native-consumer and PR certification before release open.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":777000,"agent":"gpt-6.2-sol","at":"2026-12-20T15:23:03.022Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-dfbdc594-all-G14/prepare-next-prealpha-release","wallMs":1500000}
