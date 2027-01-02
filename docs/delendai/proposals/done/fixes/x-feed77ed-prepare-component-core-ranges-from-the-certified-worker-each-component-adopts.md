---
id: x-feed77ed
title: "Prepare component core ranges from the certified worker each component adopts"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T08:55:46.688Z
shipped-in:
  - "a41b93b3d539b0456b7bf47a276ee534e25facf5"
---

# x-feed77ed — Prepare component core ranges from the certified worker each component adopts

## goal

Use the Release Engine plan's per-component adopted core when preparing the corresponding manifest constraint, including a Composer worker pinned to an earlier certified core.

## why

A local exact 0.30.0 rehearsal produced PHP coreVersion 0.11.2 with coreVersionRange >=0.12.0 <0.13.0. The project's compatibility validation correctly rejects that result. The planner already records explicit core adoption for each dependent package.

## non-goals

- Change Composer's certified worker asset pin or Packagist availability.
- Relax compatibility validation, force a promotion, or publish externally.

## slices

- global_gate: none

### S1 — Align generated ranges with the plan and prove deferred/adopted Composer compatibility
- **Status**: done
- **Files**: `tools/scripts/release/engine/prepare.script.ts`, `tools/scripts/release/engine/tests/baseline.spec.ts`
- **Gate**: none
- **Decisions**: Derive the prepared dependent manifest range using the component's already planned adoptedCoreVersion. The deferred worker pin and later certified adoption stay governed by the existing release plan.
- acceptance:
  - "`bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves that a PHP constraint continues to admit the pinned older worker through a first release whose planned core is outside that constraint, then changes to include the newer certified worker when its manifest is adopted."
  - "`bun tools/scripts/release/engine/prepare.script.ts --json` followed by `bun run validate` succeeds on an isolated rehearsal of the exact 0.30.0 source and the second preparation is idempotent. Verify the non-PHP components preserve their computed core range and no worker pin changes."
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @18d745b
- ledger: {"activeMs":69840,"agent":"gpt-6-luna","at":"2026-12-15T08:59:31.840Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-feed77ed-S1/prepare-adopted-core-range","wallMs":69840}
- shipped-in: `bbac82659c93`
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @18d745b
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @18d745b
- criterion-evidence: 1 pass tools/scripts/release/engine/tests/baseline.spec.ts @18d745b
- review-log: approved by mai-code-2-flash — verified at a41b93b3d539, validate exit 0 and tests 27/27 claimed, no recorded run cited; acceptance 2/2: (1) The frozen Bun baseline passed 27/27 tests with 219 assertions; it verifies the PHP range remains >=0.11.0 <0.11.3 for pinned core 0.11.2 while the planned cor… (2) The retained isolated first prepare is 0.30.0 with PHP core 0.11.2 and range >=0.11.0 <0.12.0 or the fixture old range >=0.11.0 <0.11.3; the fixed validate pas… — Fresh evidence: bun install --frozen-lockfile; bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail 27 pass 0 fail 219 expect calls; bun run typecheck and bun run validate pass. Retained isolated evidence inspected separately, including blocker, fixed first/second prepare JSON, identical diff digests, fixed validate, and 27/0 unit log.

## acceptance

- `bun test tools/scripts/release/engine/tests/baseline.spec.ts --bail` proves that a PHP constraint continues to admit the pinned older worker through a first release whose planned core is outside that constraint, then changes to include the newer certified worker when its manifest is adopted.
- `bun tools/scripts/release/engine/prepare.script.ts --json` followed by `bun run validate` succeeds on an isolated rehearsal of the exact 0.30.0 source and the second preparation is idempotent. Verify the non-PHP components preserve their computed core range and no worker pin changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T08:55:53.528Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-feed77ed-all-G2/prepare-adopted-core-range"}
