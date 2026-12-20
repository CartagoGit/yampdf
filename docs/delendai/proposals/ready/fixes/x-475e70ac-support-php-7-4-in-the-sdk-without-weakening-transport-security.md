---
id: x-475e70ac
title: "Support PHP 7.4+ in the SDK without weakening transport security"
kind: fix
status: ready
type: proposal
track: php
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T17:11:23.100Z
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
- **Status**: pending
- **Files**: `product/yampdf/bindings/php/composer.json`, `product/yampdf/bindings/php/README.md`, `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/src/WorkerProvisionService.php`, `product/yampdf/bindings/php/src/functions.php`, `new:product/yampdf/bindings/php/tests/php74-compatibility.php`, `product/yampdf/bindings/php/tests/worker-provision.php`, `tools/scripts/package/composer-root-compatibility.spec.ts`
- **Gate**: type
- **Decisions**: Replace PHP 8-only union/mixed types, constructor property promotion, match expressions, named internal calls, and str_contains/str_starts_with with PHP 7.4-compatible equivalents; retain typed properties, arrow functions, null-coalescing assignment, argv-array proc_open, and all existing security checks. Investigate PHP 7.3 and older separately: lower the floor only if the resulting compatibility shim is small, robust, and does not alter the contract. Add a side-effect-free compatibility probe and an explicit matrix from the supported floor through current PHP 8.6 with no artificial upper bound. Composer metadata has no upper bound.
- acceptance:
  - "Run `bun test product/yampdf/bindings/php/tests/php74-compatibility.php --bail` through the repository PHP test harness and prove the SDK source has no PHP 8-only constructs while argv-only proc_open and security guards remain present."
  - "Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` and prove the package metadata requires PHP >=7.4 without changing its core compatibility range."
  - "Run `bun run typecheck` and `bun run validate`; record that PHP 7.4 syntax compatibility is verified statically unless an existing toolbox runtime can execute it, and do not claim hosted PHP 7.4 certification without that evidence."

## acceptance

- Run `bun test product/yampdf/bindings/php/tests/php74-compatibility.php --bail` through the repository PHP test harness and prove the SDK source has no PHP 8-only constructs while argv-only proc_open and security guards remain present.
- Run `bun test tools/scripts/package/composer-root-compatibility.spec.ts --bail` and prove the package metadata requires PHP >=7.4 without changing its core compatibility range.
- Run `bun run typecheck` and `bun run validate`; record that PHP 7.4 syntax compatibility is verified statically unless an existing toolbox runtime can execute it, and do not claim hosted PHP 7.4 certification without that evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T17:11:39.983Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-475e70ac-all/work"}
