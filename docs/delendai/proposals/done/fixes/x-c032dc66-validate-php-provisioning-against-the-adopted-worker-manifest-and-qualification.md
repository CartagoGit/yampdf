---
id: x-c032dc66
title: "Validate PHP provisioning against the adopted worker manifest and qualification"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T18:09:45.009Z
shipped-in:
  - "70ff3e755ea76aa65e1eb01b6de8848465e16816"
---

# x-c032dc66 — Validate PHP provisioning against the adopted worker manifest and qualification

## goal

Remove obsolete release-specific assertions from the standalone PHP offline provisioning test while retaining exact qualified manifest integrity and canonical schema/core identity checks.

## why

Hosted bindings-tier1 on source27704fa70 fails only two stale v0.27.0 assertions after certified worker adoption; test identity must follow the admitted manifest and immutable current PHP qualification instead of a second pin.

## non-goals

- No PHP production input, worker pin, generated version, release ledger or package version changes.
- No network provisioning, registry writes or new toolbox image. Existing Bun manifest admission remains authoritative.

## slices

- global_gate: none

### S1 — Derive standalone PHP manifest assertions from current admitted identity
- **Status**: done
- **Files**: `product/yampdf/bindings/php/tests/worker-provision.php`
- **Gate**: type
- **Decisions**: Invoke existing PHP canonical manifest validator before fixture mutation, require current VersionConstant core, and if the current PHP binding has an immutable installed-default qualification require exact manifest SHA256 plus qualification schema/kind/component/version identity. Missing current-version qualification admits only the existing canonical schema and core checks; malformed available qualification fails. Add in-file negative controls for changed bytes and malformed qualification using synthetic metadata, not a second fixed release pin. Execute actual standalone PHP in the single existing toolbox and focused release admission/qualification tests. Preserve PHP production fingerprint and qualification receipt.
- acceptance:
  - "Run `bun run toolbox run php product/yampdf/bindings/php/tests/worker-provision.php`; actual offline provisioning, corruption/deadline/symlink/Composer contracts and new manifest controls pass without downloads."
  - "Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts --bail`; retain Bun authoritative admission."
  - "Run `bun run typecheck`, `bun run validate` and `git diff --check`; confirm no production PHP/state changes and no mechanical PHP bump from test-only source."
- shipped-in: `24124ceb9c4f`
- review-state: done
- review-implementer: gpt-6.1-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 70ff3e755ea7, validate exit 0 and tests 8/8 claimed, no recorded run cited; acceptance 3/3: (1) implementer reports ALL PASS; standalone actual worker provision suite passed. (2) 8 tests/49 assertions passed. (3) typecheck, validate and diff-check passed; diff is test-only. — Independent review exact merge 70ff3e755. PHP offline worker provision suite ALL PASS; focused Bun 8/49; typecheck, validate and Rust gate green. Current worker manifest hash exactly matches immutable PHP 0.13.1 qualification; no production PHP/state changes.

## acceptance

- Run `bun run toolbox run php product/yampdf/bindings/php/tests/worker-provision.php`; actual offline provisioning, corruption/deadline/symlink/Composer contracts and new manifest controls pass without downloads.
- Run `bun test tools/scripts/release/engine/tests/adopt-php-worker.spec.ts tools/scripts/release/engine/tests/composer-alias-qualification.spec.ts --bail`; retain Bun authoritative admission.
- Run `bun run typecheck`, `bun run validate` and `git diff --check`; confirm no production PHP/state changes and no mechanical PHP bump from test-only source.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":116064,"agent":"gpt-6.1-sol","at":"2026-12-20T18:10:04.523Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/x-c032dc66-all-G6/php-adopted-manifest-contract","wallMs":116064}
