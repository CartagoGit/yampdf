---
id: x-1ef5e544
title: "Empirically qualify secure PHP legacy compatibility without lowering the published floor"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T20:19:12.734Z
---

# x-1ef5e544 — Empirically qualify secure PHP legacy compatibility without lowering the published floor

## goal

Investigate and, only where empirically safe, qualify PHP 7.3 and older SDK consumers while preserving argv security, monotonic deadlines, process cleanup, Unicode paths, and exact public API parity.

## why

The published SDK currently targets PHP >=7.4, but the user requested the maximum technically safe compatibility range. PHP 7.3 is the first realistic phase because hrtime and JSON_THROW_ON_ERROR are available; older versions require explicit compatibility fallbacks and separate evidence.

## non-goals

- Do not lower composer.json or product manifests without hosted empirical certification.
- Do not weaken worker validation, argv transport, sandboxing, deadlines, or process-group cleanup.
- Do not add a duplicate SDK or public compatibility shims that change the API surface.

## slices

- global_gate: none

### S1 — Verify the PHP 7.3 direct process and syntax boundary
- **Status**: review
- **Files**: `new:product/yampdf/bindings/php/tests/php73-compatibility.php`, `new:.github/workflows/php-legacy-compatibility.yml`
- **Gate**: none
- **Decisions**: Test the existing shell-free argument vector and distinguish absent runtime capabilities from language syntax. Retain the package floor and keep investigation of any alternate transport in S2.
Keep Windows bypass_shell/CRT quoting and POSIX process-group cleanup explicit and tested.
Remove conditional namespaced shim exports; use private/native-compatible helpers while preserving public functions.
- acceptance:
  - "Run `php product/yampdf/bindings/php/tests/php73-compatibility.php` on PHP 7.3 and 7.4 with the hosted probe. Record direct argv, protocol byte round-trip, SDK syntax, and the monotonic and JSON capabilities separately."
  - "Run `bun run validate` and preserve the ordinary package installation floor."
- shipped-in: `8621604f56cf`
- ledger: {"activeMs":124821,"agent":"gpt-6.2-sol","at":"2026-12-28T07:03:50.179Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1ef5e544-S1/empirically-qualify-secure-php-legacy","wallMs":124821}
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Investigate PHP 7.2 through 5.6 fallback feasibility
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `new:product/yampdf/bindings/php/tests/php-legacy-feasibility.php`, `product/yampdf/bindings/php/tests/php73-compatibility.php`, `.github/workflows/php-legacy-compatibility.yml`, `new:docs/delendai/evidence/php-legacy-feasibility.md`
- **Gate**: none
- **Decisions**: Reuse the S1 comparison and capture native CLI lint evidence even on PHP 5.6. Measure PHP 5.6 and each 7.x minor below the floor with unmodified SDK code. Keep the existing floor unless equivalent cross-platform transport and public installation can be proven.
Do not lower the published compatibility floor as part of this investigation.
- acceptance:
  - "`php product/yampdf/bindings/php/tests/php-legacy-feasibility.php` records available monotonic clock, JSON error, process and syntax capabilities for each candidate runtime."
  - "`bun tools/scripts/package/php-runtime-matrix.script.ts` or a recorded rejection proves each older runtime is either certified with ordinary Composer cold/warm render evidence or rejected with the concrete technical/security blocker."
- shipped-in: `8a453bdb1ca7`
- ledger: {"activeMs":206800,"agent":"gpt-6.2-sol","at":"2026-12-28T07:13:51.800Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1ef5e544-S2/empirically-qualify-secure-php-legacy","wallMs":206800}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `php product/yampdf/bindings/php/tests/php73-compatibility.php` on PHP 7.3 and 7.4 with the hosted probe. Record direct argv, protocol byte round-trip, SDK syntax, and the monotonic and JSON capabilities separately.
- Run `bun run validate` and preserve the ordinary package installation floor.
- `php product/yampdf/bindings/php/tests/php-legacy-feasibility.php` records available monotonic clock, JSON error, process and syntax capabilities for each candidate runtime.
- `bun tools/scripts/package/php-runtime-matrix.script.ts` or a recorded rejection proves each older runtime is either certified with ordinary Composer cold/warm render evidence or rejected with the concrete technical/security blocker.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T20:19:30.989Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-1ef5e544-all/work"}
