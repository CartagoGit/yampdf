---
id: x-8ae84882
title: "x-475e70ac S2 follow-up: Run an empirical Composer render matrix across PHP 7.4 through current 8.x"
kind: fix
status: review
type: proposal
track: php
date: 2026-12-28
follows: x-475e70ac S2
---

# x-8ae84882 — x-475e70ac S2 follow-up: Run an empirical Composer render matrix across PHP 7.4 through current 8.x

## goal

Meet the criteria gpt-6.2-sol found unmet in x-475e70ac S2:

- Run `bun tools/scripts/package/php-runtime-matrix.script.ts` in each selected hosted PHP lane and require Composer install, lock source revision, worker operation, default render, PDF validity, and no leftover process/cache outside the isolated fixture.: Run 50678180255 and all 14 digest-verified receipts establish installation, rendering and warm-cache reuse. The runtime script sets isolated cache paths and removes its scratch directory in finally. It never observes the lane process tree or verifies scratch removal after cleanup, and the receipts are written before finally. Add an owned-process check and a post-cleanup scratch assertion to the existing lane and record their observed results.

## why

The review of x-475e70ac S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-475e70ac: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Run an empirical Composer render matrix across PHP 7.4 through current 8.x
- **Status**: review
- **Files**: `.github/workflows/php-runtime-matrix.yml`, `tools/scripts/package/php-runtime-matrix.script.ts`, `tools/scripts/package/php-runtime-matrix.spec.ts`
- **Gate**: type
- **Decisions**: Use a manually dispatched and reusable workflow with shivammathur/setup-php pinned to an immutable commit, Linux PHP 7.4 through current 8.x, and feasible macOS/Windows current lanes. Each lane uses the local VCS Composer fixture, the exact built worker, isolated per-user cache, and the pinned browser; it records runtime, lock source revision, worker digest, default render PDF signature and cleanup. Do not download runtimes locally; hosted setup provisions them. PHP 7.3 remains an explicit non-support probe unless a future lane proves an equivalent secure shim.
- acceptance:
  - "Run `bun tools/scripts/package/php-runtime-matrix.script.ts` in each selected hosted PHP lane and require Composer install, lock source revision, worker operation, default render, PDF validity, and no leftover process/cache outside the isolated fixture. — proven by tools/scripts/package/php-runtime-matrix.spec.ts"
- shipped-in: `0ebb4a66f36d`
- ledger: {"activeMs":741421,"agent":"gpt-6.2-sol","at":"2026-12-28T07:34:02.421Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-8ae84882-S1/x-475e70ac-s2-follow-up-run-an-empirical","wallMs":741421}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass tools/scripts/package/php-runtime-matrix.spec.ts @0ebb4a6

## acceptance

- Run `bun tools/scripts/package/php-runtime-matrix.script.ts` in each selected hosted PHP lane and require Composer install, lock source revision, worker operation, default render, PDF validity, and no leftover process/cache outside the isolated fixture. — proven by tools/scripts/package/php-runtime-matrix.spec.ts
