---
id: x-475e70ac
title: "Support PHP 7.4+ in the SDK without weakening transport security"
kind: fix
status: done
type: proposal
track: php
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T17:11:23.100Z
shipped-in:
  - "d80a4d11f80b"
---

# x-475e70ac — Support PHP 7.4+ in the SDK without weakening transport security

## goal

Make the PHP SDK source parse and execute on PHP 7.4 and later while preserving argv-only proc_open transport, validation, integrity checks, and the existing public contract.

## why

The Composer metadata currently requires PHP 8.0, while the SDK uses PHP 8-only syntax and helpers that prevent PHP 7.4 installations even though its transport and data model need no PHP 8 runtime behavior.

## non-goals

- Do not change the worker protocol, public operation contract, argv-only process launch, validation limits, or integrity/security policy.
- Do not claim a PHP 7.4 runtime certification when the official toolbox lacks that runtime; record syntax compatibility separately from hosted runtime certification.
- Do not add another toolbox image, download a runtime, publish packages, or modify the concurrent Packagist alias qualification files.

## slices

- global_gate: none

### S1 — Remove PHP 8-only SDK syntax and document the runtime floor
- **Status**: done
- **Files**: `composer.json`, `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/README.md`, `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/src/WorkerProvisionService.php`, `product/yampdf/bindings/php/src/functions.php`, `new:product/yampdf/bindings/php/tests/php74-compatibility.php`, `product/yampdf/bindings/php/tests/worker-provision.php`, `tools/scripts/package/composer-root-compatibility.spec.ts`, `tools/scripts/package/build-package.script.ts`, `docs/planning/support-matrix.json`
- **Gate**: type
- **Decisions**: Replace PHP 8-only union/mixed types, constructor property promotion, match expressions, named internal calls, and str_contains/str_starts_with with PHP 7.4-compatible equivalents in both the root and nested Composer adapters; retain typed properties, arrow functions, null-coalescing assignment, argv-array proc_open, and all existing security checks. Investigate PHP 7.3 and older separately and lower the floor only if the resulting shim is small and robust. Add a side-effect-free compatibility probe and an explicit matrix from the supported floor through current PHP 8.6 with no artificial upper bound. Do not claim runtime certification without actual runtime evidence.
- acceptance:
  - "Run `php product/yampdf/bindings/php/tests/php74-compatibility.php` in the official toolbox and require the source compatibility probe to pass while argv-only proc_open, validation, and integrity guards remain present."
  - "Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` and require both root and nested Composer manifests to declare PHP >=7.4 with unchanged core compatibility."
  - "Run `bun run typecheck` and `bun run validate`; record PHP 7.4 syntax evidence separately from hosted runtime certification and do not claim an upper PHP bound."
- shipped-in: `d80a4d11f80b`
- ledger: {"activeMs":1115000,"agent":"gpt-5.6-luna","at":"2026-12-20T19:35:21.242Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-475e70ac-S1/support-php-7-4-in-the-sdk-without-weakening","wallMs":8369000}
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6.2-sol
- review-log: approved by gpt-6.2-sol — verified at d80a4d11f80b, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 3/3: (1) Exact shipped revision passed the PHP source probe in the official toolbox with networking disabled. The probe checked direct argv, worker validation and integ… (2) Composer compatibility tests passed on the exact shipped revision. Both Composer manifests require >=7.4 and preserve the core dependency contract. (3) Typecheck and validate both passed on the shipped revision. The source probe identifies its limited scope and the hosted matrix records qualified runtimes sepa… — Verified the original implementation, package floor, and scoped source compatibility evidence in an independent checkout.

### S2 — Run an empirical Composer render matrix across PHP 7.4 through current 8.x
- **Status**: done
- **Files**: `.github/workflows/php-runtime-matrix.yml`, `tools/scripts/package/php-runtime-matrix.script.ts`, `new:tools/scripts/package/php-runtime-matrix.spec.ts`
- **Gate**: type
- **Decisions**: Use a manually dispatched and reusable workflow with shivammathur/setup-php pinned to an immutable commit, Linux PHP 7.4 through current 8.x, and feasible macOS/Windows current lanes. Each lane uses the local VCS Composer fixture, the exact built worker, isolated per-user cache, and the pinned browser; it records runtime, lock source revision, worker digest, default render PDF signature and cleanup. Do not download runtimes locally; hosted setup provisions them. PHP 7.3 remains an explicit non-support probe unless a future lane proves an equivalent secure shim.
- acceptance:
  - "Run `bun tools/scripts/package/php-runtime-matrix.script.ts` in each selected hosted PHP lane and require Composer install, lock source revision, worker operation, default render, PDF validity, and no leftover process/cache outside the isolated fixture."
  - "Run `.github/workflows/php-runtime-matrix.yml` with the declared Linux 7.4, 8.0, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6 matrix plus feasible macOS/Windows lanes; upload one receipt per lane and report unsupported runner/version combinations honestly."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `d80a4d11f80b`
- ledger: {"activeMs":149445,"agent":"gpt-5.6-luna","at":"2026-12-20T19:46:00.445Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-475e70ac-S2/support-php-7-4-in-the-sdk-without-weakening","wallMs":149445}
- review-state: delegated
- review-implementer: gpt-5.6-luna
- review-reviewer: gpt-6.2-sol
- follow-up: x-8ae84882
- review-log: requested_changes by gpt-6.2-sol — Unmet: 1: Run 50678180255 and all 14 digest-verified receipts establish installation, rendering and warm-cache reuse. The runtime script sets isolated cache paths and removes its scratch directory in finally. It never observes the lane process tree or verifies scratch removal after cleanup, and the receipts are written before finally. Add an owned-process check and a post-cleanup scratch assertion to the existing lane and record their observed results.; unmet: Run `bun tools/scripts/package/php-runtime-matrix.script.ts` in each selected hosted PHP lane and require Composer install, lock source revision, worker operation, default render, PDF validity, and no leftover process/cache outside the isolated fixture. => Run 50678180255 and all 14 digest-verified receipts establish installation, rendering and warm-cache reuse. The runtime script sets isolated cache paths and removes its scratch directory in finally. It never observes the lane process tree or verifies scratch removal after cleanup, and the receipts are written before finally. Add an owned-process check and a post-cleanup scratch assertion to the existing lane and record their observed results.

## acceptance

- Run `php product/yampdf/bindings/php/tests/php74-compatibility.php` in the official toolbox and require the source compatibility probe to pass while argv-only proc_open, validation, and integrity guards remain present.
- Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` and require both root and nested Composer manifests to declare PHP >=7.4 with unchanged core compatibility.
- Run `bun run typecheck` and `bun run validate`; record PHP 7.4 syntax evidence separately from hosted runtime certification and do not claim an upper PHP bound.
- Run `bun tools/scripts/package/php-runtime-matrix.script.ts` in each selected hosted PHP lane and require Composer install, lock source revision, worker operation, default render, PDF validity, and no leftover process/cache outside the isolated fixture.
- Run `.github/workflows/php-runtime-matrix.yml` with the declared Linux 7.4, 8.0, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6 matrix plus feasible macOS/Windows lanes; upload one receipt per lane and report unsupported runner/version combinations honestly.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T17:11:39.983Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-475e70ac-all/work"}
- ledger: {"activeMs":354998,"agent":"gpt-5.6-luna","at":"2026-12-20T20:21:05.998Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-475e70ac-all-G2/support-php-7-4-in-the-sdk-without-weakening","wallMs":354998}
- ledger: {"activeMs":383115,"agent":"gpt-5.6-luna","at":"2026-12-20T20:34:39.115Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-475e70ac-all-G3/support-php-7-4-in-the-sdk-without-weakening","wallMs":383115}
- ledger: {"activeMs":85249,"agent":"gpt-5.6-luna","at":"2026-12-20T20:39:50.249Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-475e70ac-all-G4/support-php-7-4-in-the-sdk-without-weakening","wallMs":85249}
- ledger: {"activeMs":787631,"agent":"gpt-5.6-luna","at":"2026-12-20T20:10:00.631Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-475e70ac-all/support-php-7-4-in-the-sdk-without-weakening","wallMs":787631}
