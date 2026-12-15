---
id: x-ba9dc7b4
title: "Report selected download coverage and source freshness accurately"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T14:20:44.178Z
shipped-in:
  - "4094dc82745f11e38b0726de90563e2566ac5c3a"
---

# x-ba9dc7b4 — Report selected download coverage and source freshness accurately

## goal

Make the shared Downloads query report selected-window coverage and distinguish fresh, partial and retained stale measurements in CLI and localized dashboard output.

## why

The completed x-952026a6 follow-up collects 90 days and preserves provider timestamps, but current query code still filters observations by the selected 7/30/90-day window while reporting the full snapshot window as requestedDays. Source summaries also count any numeric stale or partial row as measured. For a 7-day filter on a 90-day snapshot this produces a 7-day numerator against a 90-day denominator, and stale values appear in measured source counts.

## non-goals

- Do not add provider totals together or reinterpret cumulative GitHub asset counts as daily downloads.
- Do not change collection schedules, registry adapters, public deployment or package publication.
- Do not discard retained stale or partial observations; preserve their values, provenance and timestamps.

## slices

- global_gate: none

### S1 — Align coverage and source freshness across CLI and localized Downloads pages
- **Status**: done
- **Files**: `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/downloads-cli.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Derive the effective daily window from the selected filter and clamp it to the dates available in the snapshot. Report selected requested calendar days separately from observed and fresh measured daily days. Count only fresh measured and reportable-zero observations as measured; expose stale and partial numeric rows separately with their actual observation/provenance timestamps. Keep per-provider counts and freshness separate, preserve cumulative GitHub values as lifetime counters, and retain every filtered row in JSON/export. Localize new freshness and coverage labels in English and Spanish.
- acceptance:
  - "`bun test libs/package-downloads/tests/downloads-cli.spec.ts --bail` proves 7-, 30-, and 90-day filters against a 90-day snapshot, clamps a 90-day filter against a 30-day legacy snapshot, and distinguishes fresh measured, partial and stale numeric observations in shared JSON/text output without combining provider totals."
  - "`bun test apps/docs/tests/downloads.spec.ts --bail` verifies the same window and source-freshness semantics in English and Spanish dashboard output, including an old partial snapshot; all daily observations remain exportable and cumulative asset counts remain lifetime-only."
  - "`bun run typecheck` and `bun run validate` exit 0."
- ledger: {"activeMs":160772,"agent":"gpt-6-luna","at":"2026-12-14T14:33:11.772Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-ba9dc7b4-S1/downloads-coverage-freshness","wallMs":160772}
- shipped-in: `4094dc82745f`
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts @0aa0fd4
- criterion-evidence: 2 pass apps/docs/tests/downloads.spec.ts @0aa0fd4
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: deepseek-v4.1-flash
- criterion-evidence: 1 pass libs/package-downloads/tests/downloads-cli.spec.ts @0aa0fd4
- criterion-evidence: 2 pass apps/docs/tests/downloads.spec.ts @0aa0fd4
- review-log: approved by deepseek-v4.1-flash — verified at 4094dc82745f, validate exit 0 and tests 12/12 claimed, no recorded run cited; acceptance 3/3: (1) Ran once; exit 0, 10 tests passed, 0 failed, 57 assertions. (2) Ran once; exit 0, 2 tests passed, 0 failed, 27 assertions. (3) typecheck exited 0; validate: PASS. — Approved x-ba9dc7b4 S1 at 4094dc82745f11e38b0726de90563e2566ac5c3a: downloads CLI 10/10, docs dashboard 2/2, typecheck and validate pass.

## acceptance

- `bun test libs/package-downloads/tests/downloads-cli.spec.ts --bail` proves 7-, 30-, and 90-day filters against a 90-day snapshot, clamps a 90-day filter against a 30-day legacy snapshot, and distinguishes fresh measured, partial and stale numeric observations in shared JSON/text output without combining provider totals.
- `bun test apps/docs/tests/downloads.spec.ts --bail` verifies the same window and source-freshness semantics in English and Spanish dashboard output, including an old partial snapshot; all daily observations remain exportable and cumulative asset counts remain lifetime-only.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T14:20:48.577Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-ba9dc7b4-all-G2/work"}
