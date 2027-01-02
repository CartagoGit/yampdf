---
id: c-bab8a528
title: "Adopt the certified v0.58.0 worker for the Composer qualification repair"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T08:34:08.155Z
shipped-in:
  - "39d9f0d881510e11794f66fdb043519c6b9e8e22"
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
- **Status**: done
- **DependsOn**: [c-2674c574]
- **Files**: `product/yampdf/bindings/php/src/worker-assets.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `product/yampdf/bindings/php/composer.json`, `composer.json`, `releases/compatibility.json`
- **Gate**: type
- **Decisions**: Use the existing PHP adoption and compatibility generators. Keep the existing public receipt and pin. Prepare and qualify the next version in a subsequent release unit.
- acceptance:
  - "Run `bun run release:adopt-php-worker --tag=v0.58.0 --apply`; verify eight targets and that a repeated dry run is unchanged."
  - "Run `bun run validate` and `bun tools/scripts/release/engine/prepare.script.ts --repair-alpha-qualification --dry-run --json`; verify a new PHP version is planned without editing the pin or public receipt."
- shipped-in: `f92dd8c0e67d`
- ledger: {"activeMs":135057,"agent":"gpt-6.2-sol","at":"2026-12-29T08:39:50.057Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-bab8a528-S1/adopt-the-certified-v0-58-0-worker-for-the","wallMs":135057}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 39d9f0d88151, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) At delivering merge 39d9f0d881510e11794f66fdb043519c6b9e8e22, the committed PHP worker manifest exactly matches the official v0.58.0 manifest SHA-256 de28706c7… (2) `bun run validate` passed. The real repair prepare dry run planned PHP 0.17.1 from 0.17.0 (and downloads 0.1.24) for project 0.59.0, with dryRun=true. SHA-256 … — Independent S1 review against exact delivering merge 39d9f0d881510e11794f66fdb043519c6b9e8e22. Focused adoption tests passed 2/2 and full validate passed. The official v0.58.0 adoption plan verified the committed eight-target manifest; repeated dry runs were unchanged. Real repair dry run planned PHP 0.17.1 while worker pin and public receipt ledger remained byte-identical. No registry or deployment actions were taken.

## acceptance

- Run `bun run release:adopt-php-worker --tag=v0.58.0 --apply`; verify eight targets and that a repeated dry run is unchanged.
- Run `bun run validate` and `bun tools/scripts/release/engine/prepare.script.ts --repair-alpha-qualification --dry-run --json`; verify a new PHP version is planned without editing the pin or public receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T08:34:19.640Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-bab8a528-all/work"}
