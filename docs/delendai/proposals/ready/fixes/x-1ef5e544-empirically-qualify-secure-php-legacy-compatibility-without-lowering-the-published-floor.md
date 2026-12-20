---
id: x-1ef5e544
title: "Empirically qualify secure PHP legacy compatibility without lowering the published floor"
kind: fix
status: ready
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

### S1 — Qualify PHP 7.3 secure transport and API parity
- **Status**: pending
- **Files**: `product/yampdf/bindings/php/src/Client.php`, `product/yampdf/bindings/php/src/WorkerProvisionService.php`, `product/yampdf/bindings/php/src/functions.php`, `new:product/yampdf/bindings/php/tests/php73-compatibility.php`, `new:product/yampdf/bindings/php/tests/php73-process-security.php`, `new:.github/workflows/php-legacy-compatibility.yml`
- **Gate**: none
- **Decisions**: Use direct process APIs and byte-safe argv handling; never interpolate payload into a shell command.
Keep Windows bypass_shell/CRT quoting and POSIX process-group cleanup explicit and tested.
Remove conditional namespaced shim exports; use private/native-compatible helpers while preserving public functions.
- acceptance:
  - "`php product/yampdf/bindings/php/tests/php73-compatibility.php` proves syntax and API parity without changing the published manifest."
  - "`php product/yampdf/bindings/php/tests/php73-process-security.php` proves fixed executable argv, injection-resistant payload stdin, Unicode paths, monotonic timeout and process-group cleanup."
  - "`bun tools/scripts/package/php-runtime-matrix.script.ts` on an actual PHP 7.3 lane proves ordinary Composer installation plus cold and warm default render with no engine or worker override."

### S2 — Investigate PHP 7.2 through 5.6 fallback feasibility
- **Status**: pending
- **Files**: `new:product/yampdf/bindings/php/tests/php-legacy-feasibility.php`, `new:docs/delendai/proposals/review/php-legacy-feasibility.md`
- **Gate**: none
- **Decisions**: Do not promise EOL runtime support from static syntax scans; require real runtime and platform evidence.
Do not lower the published compatibility floor as part of this investigation.
- acceptance:
  - "`php product/yampdf/bindings/php/tests/php-legacy-feasibility.php` records available monotonic clock, JSON error, process and syntax capabilities for each candidate runtime."
  - "`bun tools/scripts/package/php-runtime-matrix.script.ts` or a recorded rejection proves each older runtime is either certified with ordinary Composer cold/warm render evidence or rejected with the concrete technical/security blocker."

## acceptance

- `php product/yampdf/bindings/php/tests/php73-compatibility.php` proves syntax and API parity without changing the published manifest.
- `php product/yampdf/bindings/php/tests/php73-process-security.php` proves fixed executable argv, injection-resistant payload stdin, Unicode paths, monotonic timeout and process-group cleanup.
- `bun tools/scripts/package/php-runtime-matrix.script.ts` on an actual PHP 7.3 lane proves ordinary Composer installation plus cold and warm default render with no engine or worker override.
- `php product/yampdf/bindings/php/tests/php-legacy-feasibility.php` records available monotonic clock, JSON error, process and syntax capabilities for each candidate runtime.
- `bun tools/scripts/package/php-runtime-matrix.script.ts` or a recorded rejection proves each older runtime is either certified with ordinary Composer cold/warm render evidence or rejected with the concrete technical/security blocker.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-5.6-luna","at":"2026-12-20T20:19:30.989Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-5.6-luna/x-1ef5e544-all/work"}
