---
id: c-4de35bf3
title: "Prepare the YamPdf 0.58.0 pre-alpha release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T04:41:11.583Z
---

# c-4de35bf3 — Prepare the YamPdf 0.58.0 pre-alpha release

## goal

Prepare the mechanically computed pre-alpha minor for finite physical geometry and the independently certified release-engine improvements.

## why

The exact develop release plan at fb86abb3feb7ca7ba7edf5d370fea60170ab060c selects project 0.58.0 pre-alpha. The geometry correction changes the contract shared by affected components. It leaves independent versions outside the plan untouched. The preceding gate optimization has successful exact CI and formal review.

## non-goals

- Promoting the lifecycle stage, hand-editing any version number, dispatching registry publication from a worktree, deploying Pages, or declaring public installation before independent registry evidence.

## slices

- global_gate: none

### S1 — Generate the exact project and component release metadata
- **Status**: review
- **Files**: `CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `apps/runner/CHANGELOG.md`, `composer.json`, `package.json`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/python/CHANGELOG.md`, `product/yampdf/bindings/python/pyproject.toml`, `product/yampdf/bindings/python/src/yampdf/version_constant.py`, `product/yampdf/bindings/ts/CHANGELOG.md`, `product/yampdf/bindings/ts/package.json`, `product/yampdf/bindings/ts/src/version.constant.ts`, `product/yampdf/core/CHANGELOG.md`, `product/yampdf/core/Cargo.lock`, `product/yampdf/core/Cargo.toml`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use the Release Engine from the current integrated revision with no lifecycle option. Validate exact component scope, changelogs, Rust lockfile and compatibility projection. Preserve registry receipts; subsequent promotion uses the exact GitHub gates and may dispatch npm only under the current authorization.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` and compare the stage, project version and exact independent changes with the integrated plan."
  - "Run `bun tools/scripts/release/engine/prepare.script.ts`, `bun run validate` and `bun run typecheck`. Reapply the same preparation and verify the tracked tree is unchanged."
- shipped-in: `eebbf895b82c`
- ledger: {"activeMs":159632,"agent":"gpt-6.2-sol","at":"2026-12-29T04:47:50.632Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-4de35bf3-S1/prepare-the-yampdf-0-58-0-pre-alpha-release","wallMs":159632}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --dry-run --json` and compare the stage, project version and exact independent changes with the integrated plan.
- Run `bun tools/scripts/release/engine/prepare.script.ts`, `bun run validate` and `bun run typecheck`. Reapply the same preparation and verify the tracked tree is unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T04:41:19.638Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-4de35bf3-all/work"}
