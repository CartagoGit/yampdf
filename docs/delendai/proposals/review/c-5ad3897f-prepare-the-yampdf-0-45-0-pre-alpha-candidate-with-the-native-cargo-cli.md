---
id: c-5ad3897f
title: "Prepare the YamPdf 0.45.0 pre-alpha candidate with the native Cargo CLI"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T19:28:03.532Z
---

# c-5ad3897f — Prepare the YamPdf 0.45.0 pre-alpha candidate with the native Cargo CLI

## goal

Generate and certify the next pre-alpha candidate containing the native Cargo CLI and shared renderBatch contract checks.

## why

The standalone CLI and its public proof controls are integrated. The release engine plans independent component versions after the batch contract change. The first Cargo archive carrying the binary must be built and exercised against an exact versioned source.

## non-goals

- No registry writes or production deployment in this preparation.
- No lifecycle promotion or claim that all channels are publicly available.

## slices

- global_gate: none

### S1 — Prepare and certify the exact 0.45.0 pre-alpha source
- **Status**: review
- **Files**: `package.json`, `CHANGELOG.md`, `releases/state.json`, `releases/compatibility.json`, `composer.json`, `product/yampdf/core/Cargo.toml`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/src/VersionConstant.php`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Generate versions and changelogs with the release engine. Preserve publication receipts and keep the lifecycle at pre-alpha. Qualify the exact candidate archive and require successful CI at that commit before any promotion.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the resulting worktree for idempotence, and verify historical receipts are unchanged."
  - "Run `bun run validate` and the existing all-target Rust gate. Record exact hosted CI and smoke the Cargo candidate CLI before promotion."
- shipped-in: `d14c739e3ca9`
- ledger: {"activeMs":44528,"agent":"gpt-6.2-sol","at":"2026-12-27T19:30:59.528Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-5ad3897f-S1/prepare-0-45-0","wallMs":44528}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --json` twice, compare the resulting worktree for idempotence, and verify historical receipts are unchanged.
- Run `bun run validate` and the existing all-target Rust gate. Record exact hosted CI and smoke the Cargo candidate CLI before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:28:09.110Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-5ad3897f-all/work"}
