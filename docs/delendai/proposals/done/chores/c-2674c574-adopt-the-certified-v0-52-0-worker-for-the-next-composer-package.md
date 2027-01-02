---
id: c-2674c574
title: "Adopt the certified v0.52.0 worker for the next Composer package"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T22:46:50.392Z
shipped-in:
  - "4cb02f91aa0e58d2b1db23fc514c2404329eb070"
---

# c-2674c574 — Adopt the certified v0.52.0 worker for the next Composer package

## goal

Advance the default PHP worker to the already published core 0.17.4 and make the next independent PHP version eligible for a real Composer qualification.

## why

PHP 0.16.2 retained the v0.45.0 worker and its Composer alias was deferred. A cold ordinary local Composer install confirmed 0.16.2 can render, but the original release is immutable. Use the already public certified v0.52.0 worker as the next package input, then qualify the new exact package before creating any alias.

## non-goals

- Publishing to Packagist, modifying existing Git tags, replacing recorded publication receipts, or versioning PHP manually.

## slices

- global_gate: none

### S1 — Admit the exact public worker for PHP
- **Status**: done
- **Files**: `product/yampdf/bindings/php/src/worker-assets.json`, `product/yampdf/bindings/php/src/VersionConstant.php`, `releases/compatibility.json`
- **Gate**: type
- **Decisions**: Use the canonical adoption and compatibility generators. Keep the existing PHP and project versions and every public receipt. Plan the independent PHP version from the adopted manifest.
- acceptance:
  - "Run `bun run release:adopt-php-worker --tag=v0.52.0` and `bun run release:adopt-php-worker --tag=v0.52.0 --apply`; verify all eight targets and that a repeated dry run is unchanged."
  - "Run `bun run validate` and `bun run release:plan --json` from the exact adopted source. Verify the planned PHP change and preserve the currently published Composer version and receipt."
- shipped-in: `83e035d787ef`
- ledger: {"activeMs":271371,"agent":"gpt-6.2-sol","at":"2026-12-28T22:53:16.371Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-2674c574-S1/adopt-the-certified-v0-52-0-worker-for-the-next","wallMs":271371}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 4cb02f91aa0e, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Ran both exact commands against delivery 83e035d787ef93ead506a6d1be1d84f7c5ffa139. Both dry runs were byte-identical; they identify the public v0.52.0 revision… (2) In exact 83e035 tree, bun run validate passed and release plan had no blockers. Plan reports PHP 0.16.2→0.16.3 patch publish=true, adopted core 0.17.4 (previou… — Independent exact review by gpt-6-luna. The S1 delivering merge 4cb02f91aa0e58d2b1db23fc514c2404329eb070 contains the shipped 83e035 adoption. Exact historical acceptance commands, plan, worker adoption tests, typecheck and validate all pass. No registry publication or tag changes.
- review-attribution: gpt-6.2-sol from commit 4cb02f91aa0e names refs/heads/wip/implement/gpt-6.2-sol/c-2674c574-S1/adopt-the-certified-v0-52-0-worker-for-the-next (4cb02f91aa0e58d2b1db23fc514c2404329eb070), opened by gpt-6-luna

## acceptance

- Run `bun run release:adopt-php-worker --tag=v0.52.0` and `bun run release:adopt-php-worker --tag=v0.52.0 --apply`; verify all eight targets and that a repeated dry run is unchanged.
- Run `bun run validate` and `bun run release:plan --json` from the exact adopted source. Verify the planned PHP change and preserve the currently published Composer version and receipt.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T22:46:57.356Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-2674c574-all/php-certified-worker-v052"}
