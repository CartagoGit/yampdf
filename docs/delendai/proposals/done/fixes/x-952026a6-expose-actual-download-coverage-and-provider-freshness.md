---
id: x-952026a6
title: "Expose actual download coverage and provider freshness"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T08:04:59.853Z
shipped-in:
  - "6e9f698d589f"
---

# x-952026a6 — Expose actual download coverage and provider freshness

## goal

Make the CLI and dashboard report the same available coverage and freshness for every selected source.

## why

The dashboard offers 90 days while scheduled snapshots request 30. A direct official npm range probe for yampdf over 2026-09-15 through 2026-12-13 returned all 90 daily records. The query also exposes only snapshot age even when some provider measurements are retained after a failure. A browser rehearsal with the full npm result overflowed the page by 65 px at a 390 px viewport. At 320 px the Spanish site navigation also overflowed once the chart was constrained.

## non-goals

- Add package telemetry or public deployment.
- Treat the npm rolling version endpoint or GitHub asset totals as daily time series.

## slices

- global_gate: none

### S1 — Collect and display honest coverage and freshness end to end
- **Status**: done
- **Files**: `.github/workflows/package-downloads.yml`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/downloads.spec.ts`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `libs/package-downloads/downloads-cli.service.ts`, `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/downloads.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `tools/scripts/package/downloads-collect.script.ts`, `tools/scripts/package/downloads-collect.spec.ts`
- **Gate**: type
- **Decisions**: Collect one bounded 90-day range by default and distinguish requested calendar days, observed daily counts, and version or cumulative data. Apply the same query to CLI JSON, CLI text, and dashboard. Existing 30-day and partial snapshots remain readable, with selected coverage disclosed. Do not construct counts for missing dates. Derive source and scope coverage from validated observations. Preserve observation and payload timestamps on failure or conditional cache reuse. Distinguish stale fallback from omitted partial rows and distinguish snapshot creation from last successful provider evidence. Keep the existing provider failure, counter-reset, and historical receipt behavior. Size the bars within the chart, allow mobile site navigation to wrap, and leave the full history table scrollable inside its own panel.
- acceptance:
  - "`bun run validate` and `bun run typecheck` exit 0."
  - "`bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts --bail` proves a 90-day selection with full and partial legacy snapshots, honest source and scope, and compatible exported rows."
  - "`bun test tools/scripts/package/downloads-collect.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts --bail` proves mixed provider success, per-source failure, unchanged conditional responses, and partial restoration without fresh-looking stale rows."
  - "A browser check at 320, 390, and 1440 px with 90 daily npm observations keeps the page within the viewport and exports every daily observation."
- shipped-in: `6e9f698d589f`
- ledger: {"activeMs":242000,"agent":"gpt-5.6-luna","at":"2026-12-14T09:53:33.275Z","generation":1,"models":[{"model":"gpt-5.6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-5.6-luna/x-952026a6-S1/expose-actual-download-coverage-and-provider","wallMs":242000}
- criterion-evidence: 2 pass libs/package-downloads/tests/downloads-cli.spec.ts @73256d0
- criterion-evidence: 3 pass tools/scripts/package/downloads-collect.spec.ts @73256d0
- review-state: done
- review-implementer: gpt-5.6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 2 pass libs/package-downloads/tests/downloads-cli.spec.ts @73256d0
- criterion-evidence: 3 pass tools/scripts/package/downloads-collect.spec.ts @73256d0
- review-log: approved by mai-code-2-flash — verified at 6e9f698d589f, validate exit 0 and tests 32/32 claimed, no recorded run cited; acceptance 4/4: (1) Both ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g45): bun run validate exit 0 with verdict "validate: PASS"; bun run typecheck … (2) Ran exactly as declared: exit 0 with 11 pass, 0 fail, 63 expect() calls (4.88s) — the 90-day selection, full/partial legacy-snapshot, honest source/scope and c… (3) Ran exactly as declared: exit 0 with 21 pass, 0 fail, 128 expect() calls (5.72s) — mixed-provider success, per-source failure, unchanged conditional responses … (4) Performed the browser check end to end: (1) collected a REAL90-day snapshot with `bun tools/scripts/package/downloads-collect.script.ts --days 90` (exit 0, "Wr… — All four acceptance items executed in the review worktree at the tree containing delivery 6e9f698d589f (ancestor of HEAD): validate/typecheck exit0, cli+docs11/11, collect+cli+docs21/21 (32 countable tests), and the real-data browser rehearsal above. Non-goals hold: no fabricated data (the check used a live90-day collection), export reflects the active window/filter, layout fixes are CSS-only (no content removal).

## acceptance

- `bun run validate` and `bun run typecheck` exit 0.
- `bun test libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts --bail` proves a 90-day selection with full and partial legacy snapshots, honest source and scope, and compatible exported rows.
- `bun test tools/scripts/package/downloads-collect.spec.ts libs/package-downloads/tests/downloads-cli.spec.ts apps/docs/tests/downloads.spec.ts --bail` proves mixed provider success, per-source failure, unchanged conditional responses, and partial restoration without fresh-looking stale rows.
- A browser check at 320, 390, and 1440 px with 90 daily npm observations keeps the page within the viewport and exports every daily observation.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T08:05:06.465Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-952026a6-all-G8/downloads-coverage-and-freshness"}
