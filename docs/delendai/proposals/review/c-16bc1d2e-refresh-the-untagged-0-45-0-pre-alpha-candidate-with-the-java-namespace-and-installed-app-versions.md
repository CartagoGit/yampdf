---
id: c-16bc1d2e
title: "Refresh the untagged 0.45.0 pre-alpha candidate with the Java namespace and installed app versions"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T20:15:26.903Z
---

# c-16bc1d2e — Refresh the untagged 0.45.0 pre-alpha candidate with the Java namespace and installed app versions

## goal

Keep 0.45.0 pre-alpha and refresh the mechanically generated versions and release notes after the verified Maven namespace and Pages/CLI application version changes.

## why

The original candidate predates the new Maven namespace, signed package diagnostics and app version outputs. The exact planner now proposes Maven 0.3.4 and no blockers. The old project tag does not exist and must not be superseded with a public rebuild.

## non-goals

- No tags, registry publication, Pages deployment or stable lifecycle change. Release promotion requires fresh exact hosted proof.

## slices

- global_gate: none

### S1 — Regenerate and prove the exact candidate metadata
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `composer.json`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/src/VersionConstant.php`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `product/yampdf/bindings/java/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Reuse the release engine. Preserve publication receipts and independent binding versions. Generate only the next untagged 0.45.0 pre-alpha metadata and require exact resulting CI before any promotion.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the resulting diff and verify Maven moves to independently calculated 0.3.4 without modifying receipts."
  - "Run `bun run validate` and `bun test tools/scripts/release/engine/tests` for the mechanical candidate. Reconfirm source package coordinates and the pre-alpha stage."
- shipped-in: `44838a7b46ad`
- ledger: {"activeMs":109449,"agent":"gpt-6.2-sol","at":"2026-12-27T20:20:11.449Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-16bc1d2e-S1/refresh-the-untagged-0-45-0-pre-alpha-candidate","wallMs":109449}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the resulting diff and verify Maven moves to independently calculated 0.3.4 without modifying receipts.
- Run `bun run validate` and `bun test tools/scripts/release/engine/tests` for the mechanical candidate. Reconfirm source package coordinates and the pre-alpha stage.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T20:15:33.864Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-16bc1d2e-all/work"}
