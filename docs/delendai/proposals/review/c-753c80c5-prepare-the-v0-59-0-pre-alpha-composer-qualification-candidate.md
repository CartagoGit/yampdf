---
id: c-753c80c5
title: "Prepare the v0.59.0 pre-alpha Composer qualification candidate"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T08:40:58.957Z
---

# c-753c80c5 — Prepare the v0.59.0 pre-alpha Composer qualification candidate

## goal

Generate the exact privately prepared pre-alpha successor and qualify PHP 0.17.1 from an ordinary cold Composer install.

## why

The pinned v0.58.0 Composer alias was permanently deferred. The one-use repair requires an independently versioned PHP package with exact cold installed default-render evidence before any public release decision.

## non-goals

- No main promotion, Git tags, registry publication, Pages deployment or lifecycle transition. Preserve the active pin and public receipts.

## slices

- global_gate: none

### S1 — Generate exact metadata and measure the installed PHP package
- **Status**: review
- **DependsOn**: [c-bab8a528, x-6bbb580e]
- **Files**: `CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/downloads/package.json`, `composer.json`, `package.json`, `product/yampdf/bindings/php/CHANGELOG.md`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Generate versions, changelog and compatibility with the Release Engine. Measure and commit the exact package proof separately. Continue only on the exact dry-run plan, preserving the old pin and the unchanged component identities.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --repair-alpha-qualification --dry-run --json` then the same command without dry-run; verify exact versions, old pin and unchanged public receipts."
  - "Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` on the committed candidate and confirm the exact cold installed default render before committing the proof."
  - "Run `bun run release:plan --json`, `bun run validate` and `bun run typecheck`; verify the planned Composer alias is qualified and potential public promotion remains subject to existing gates."
- shipped-in: `cd46144d52a6`
- ledger: {"activeMs":199735,"agent":"gpt-6.2-sol","at":"2026-12-29T08:47:14.735Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-753c80c5-S1/prepare-the-v0-59-0-pre-alpha-composer","wallMs":199735}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --repair-alpha-qualification --dry-run --json` then the same command without dry-run; verify exact versions, old pin and unchanged public receipts.
- Run `bun tools/scripts/package/php-default-render-proof.script.ts --allow-downloads --record` on the committed candidate and confirm the exact cold installed default render before committing the proof.
- Run `bun run release:plan --json`, `bun run validate` and `bun run typecheck`; verify the planned Composer alias is qualified and potential public promotion remains subject to existing gates.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T08:41:07.644Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-753c80c5-all/work"}
