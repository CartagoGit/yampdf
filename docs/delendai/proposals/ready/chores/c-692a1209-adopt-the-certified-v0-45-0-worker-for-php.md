---
id: c-692a1209
title: "Adopt the certified v0.45.0 worker for PHP"
kind: chore
status: ready
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T22:30:06.706Z
---

# c-692a1209 — Adopt the certified v0.45.0 worker for PHP

## goal

Integrate the single verified PHP worker manifest needed to prepare the next independent Composer release.

## why

The provisional c-f381cb26 rehearsal proved an ordinary Composer install and real rendering with the v0.45.0 worker. Its package version and qualification are source bound and must be generated again by the certified release.

## non-goals

- Do not change PHP or project version metadata, changelogs, Composer aliases, or existing release receipts.
- Do not publish Git tags or registry packages.

## slices

- global_gate: none

### S1 — Verify and adopt the published worker manifest
- **Status**: pending
- **Files**: `product/yampdf/bindings/php/src/worker-assets.json`
- **Gate**: none
- **Decisions**: Use the existing PHP worker admission against the exact published v0.45.0 project tag. The separately owned release unit generates and qualifies its own package.
- acceptance:
  - "Run `bun run release:adopt-php-worker --tag=v0.45.0 --apply` and verify the applied manifest matches c-f381cb26 adoption and the published asset digest."
  - "Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts` and `bun run validate`."

## acceptance

- Run `bun run release:adopt-php-worker --tag=v0.45.0 --apply` and verify the applied manifest matches c-f381cb26 adoption and the published asset digest.
- Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T22:30:16.971Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-692a1209-all-G5/php-certified-worker-adoption"}
