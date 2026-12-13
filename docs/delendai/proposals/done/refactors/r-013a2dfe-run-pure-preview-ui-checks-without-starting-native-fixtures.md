---
id: r-013a2dfe
title: "Run pure Preview UI checks without starting native fixtures"
kind: refactor
status: done
type: proposal
track: quality
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T11:40:36.874Z
shipped-in:
  - "4ad1e9c9e35f"
---

# r-013a2dfe — Run pure Preview UI checks without starting native fixtures

## goal

Separate the pure Preview formatting and UI policy assertions from native server setup while preserving the cases the normal suite runs.

## why

The file-level hook in preview.spec.ts provisions Chromium and starts a real Preview server even when selecting a static source assertion. One exact cold run took 102.75 seconds to execute a 0.76-millisecond ordering assertion. The isolated candidate preserved all 22 moved cases and their 2,029 assertions. Bun ran them in 0.11 seconds on the same host without native artifacts, Rust, Chrome or Docker.

## non-goals

- Change production Preview behavior, weaken native integration setup, change the broader suite timeout, or change the assembly of the regular Preview gate.

## slices

- global_gate: none

### S1 — Move the runtime-independent assertions into a normal Bun unit spec
- **Status**: done
- **Files**: `apps/preview/tests/preview.spec.ts`, `new:apps/preview/tests/preview-ui.unit.spec.ts`
- **Gate**: type
- **Decisions**: Move the existing byte-size and UI policy groups with their existing imports and assertions. Keep the whole real-core group with its original native setup and teardown. Wall-clock samples are evidence from the named host. Confirm the standard tests glob still includes both specs and use the exact combined source after the separate timing follow-up preserves the byte-size contract.
- acceptance:
  - "`bun test apps/preview/tests/preview-ui.unit.spec.ts --bail` passes all 22 cases without a managed engine, native artifacts, Docker or acquisition commands."
  - "`bun test apps/preview/tests/preview-ui.unit.spec.ts --test-name-pattern 'app validates empty HTML before fetch and separates transport from viewer failures' --bail` verifies the same ordering assertions without triggering the integration hooks."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- criterion-evidence: 2 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- ledger: {"activeMs":207735,"agent":"gpt-6.2-sol","at":"2026-12-13T11:45:27.735Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-013a2dfe-S1/run-pure-preview-ui-checks-without-starting","wallMs":207735}
- shipped-in: `4ad1e9c9e35f`
- criterion-evidence: 1 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- criterion-evidence: 2 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- criterion-evidence: 2 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- criterion-evidence: 1 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- criterion-evidence: 2 fail apps/preview/tests/preview-ui.unit.spec.ts @0bcf43c
- review-log: approved by mai-code-2-flash — verified at 4ad1e9c9e35f, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 3/3: (1) 22/22 passed in 65ms with 2029 assertions and no engine/Docker setup output (2) 1/1 passed with 22 assertions (3) bun run typecheck exited 0 and bun run validate passed — S1 independently reviewed in G22: pure UI unit spec 22/22, ordering pattern 1/1, tsc and validate pass; no engine or Docker was started.

## acceptance

- `bun test apps/preview/tests/preview-ui.unit.spec.ts --bail` passes all 22 cases without a managed engine, native artifacts, Docker or acquisition commands.
- `bun test apps/preview/tests/preview-ui.unit.spec.ts --test-name-pattern 'app validates empty HTML before fetch and separates transport from viewer failures' --bail` verifies the same ordering assertions without triggering the integration hooks.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-13T11:40:43.598Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/r-013a2dfe-all/work"}
