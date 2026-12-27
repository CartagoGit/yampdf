---
id: c-3f491aad
title: "Prepare the next certified pre-alpha release with native CLI and updated SDK guides"
kind: chore
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T14:13:37.747Z
---

# c-3f491aad — Prepare the next certified pre-alpha release with native CLI and updated SDK guides

## goal

Generate the mechanically computed SDK versions and package release notes for the updated registry metadata and onboarding.

## why

The expanded release plan replaces untagged project draft 0.42.1. The native CLI changes and shipped SDK README fingerprints are now part of the candidate. Verify final head after reader and Maven diagnostic deliveries.

## non-goals

- Do not upload new registry packages, rewrite published tags or introduce an alpha channel. Maven validation diagnosis is a separate read-only operation.

## slices

- global_gate: none

### S1 — Prepare the final exact candidate with independent component versions
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `composer.json`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/go/CHANGELOG.md`, `product/yampdf/bindings/dotnet/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --supersede-untagged=0.42.1 --json` on the final candidate and verify a second ordinary preparation is idempotent."
  - "Run `bun run validate` and the exact hosted certification for the final source; require fresh PHP default-render qualification before the numeric alias is eligible."
- shipped-in: `5e0d39c1e469`
- ledger: {"activeMs":164038,"agent":"gpt-6.2-sol","at":"2026-12-27T14:25:35.038Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-3f491aad-S1/prepare-prealpha-sdk-archives","wallMs":164038}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --supersede-untagged=0.42.1 --json` on the final candidate and verify a second ordinary preparation is idempotent.
- Run `bun run validate` and the exact hosted certification for the final source; require fresh PHP default-render qualification before the numeric alias is eligible.
