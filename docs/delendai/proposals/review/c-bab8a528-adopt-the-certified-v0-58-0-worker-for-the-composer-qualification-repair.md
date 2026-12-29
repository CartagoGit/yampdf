---
id: c-bab8a528
title: "Adopt the certified v0.58.0 worker for the Composer qualification repair"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T08:34:08.155Z
---

# c-bab8a528 — Adopt the certified v0.58.0 worker for the Composer qualification repair

## goal

Prepare the next independently versioned PHP package from the certified public core 0.19.0 worker.

## why

The pinned v0.58.0 ledger deferred PHP 0.17.0's numeric alias and that exact package cannot get a late alias. All eight public v0.58.0 workers are verified by the adoption command. A new PHP package is needed to exercise the one-use qualification repair.

## non-goals

- No registry publication, Git tag, stored publication receipt change, or manually assigned version.

## slices

- global_gate: none

### S1 — Admit the exact public worker for PHP
- **Status**: review
- **DependsOn**: [c-2674c574]
- **Files**: `product/yampdf/bindings/php/src/worker-assets.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/php/composer.json`, `composer.json`, `releases/compatibility.json`
- **Gate**: type
- **Decisions**: Use the existing PHP adoption and compatibility generators. Keep the existing public receipt and pin. Prepare and qualify the next version in a subsequent release unit.
- acceptance:
  - "Run `bun run release:adopt-php-worker --tag=v0.58.0 --apply`; verify eight targets and that a repeated dry run is unchanged."
  - "Run `bun run validate` and `bun tools/scripts/release/engine/prepare.script.ts --repair-alpha-qualification --dry-run --json`; verify a new PHP version is planned without editing the pin or public receipt."
- shipped-in: `f92dd8c0e67d`
- ledger: {"activeMs":135057,"agent":"gpt-6.2-sol","at":"2026-12-29T08:39:50.057Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-bab8a528-S1/adopt-the-certified-v0-58-0-worker-for-the","wallMs":135057}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run release:adopt-php-worker --tag=v0.58.0 --apply`; verify eight targets and that a repeated dry run is unchanged.
- Run `bun run validate` and `bun tools/scripts/release/engine/prepare.script.ts --repair-alpha-qualification --dry-run --json`; verify a new PHP version is planned without editing the pin or public receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T08:34:19.640Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-bab8a528-all/work"}
