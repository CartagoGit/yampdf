---
id: x-af24ffd5
title: "Apply download snapshot freshness at query time and preserve detail export coverage"
kind: fix
status: ready
type: proposal
track: general
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T09:47:14.820Z
---

# x-af24ffd5 — Apply download snapshot freshness at query time and preserve detail export coverage

## goal

Use the same existing snapshot freshness rule in CLI and Pages and export associated project assets with their own exact report scope.

## why

At d57d2419, markSnapshotStale is used only in collector tests, while selectPackageDownloads in downloads-query.service.ts calculates dataAgeMs but counts old measured rows as fresh; old static snapshots remain measured after 48h. UI applies same query then appends linked project assets to export observations without recalculating report packages/coverage/filter scope. Existing x-ba9dc7b4/x-952026a6 and x-94b10748 cover selection/provider fields and distinct counters, but not elapsed-time query reclassification or export scope.

## non-goals

- Do not discard historical measurements, treat absence as zero or sum registry/asset counters.
- Do not make any publication or live registry assumption.

## slices

- global_gate: none

### S1 — Classify aged snapshots in the shared query and keep related asset evidence scoped
- **Status**: pending
- **Files**: `libs/package-downloads/downloads-query.service.ts`, `libs/package-downloads/downloads.service.ts`, `libs/package-downloads/downloads-cli.service.ts`, `libs/package-downloads/tests/downloads-cli.spec.ts`, `tools/scripts/package/downloads-collect.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Move the existing pure markSnapshotStale function to the browser-safe query module and re-export it from the collector to preserve callers. Apply the same existing 48-hour rule in query time with injected clock, preserve counts/intervals and old notes, add selected UTC window to report and UI. Restrict package detail linked asset report by exact project release tag inside the shared query and nest this separately scoped report in export, ensuring metadata and displayed rows agree. Existing overview and CLI report shape remain compatible except additive fields. No live provider changes.
- acceptance:
  - "Run bun test libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/downloads-collect.spec.ts --bail with old snapshot at 48h boundary, stale count preserved, missing stays missing, shared CLI query equality, exact project tag selection and scoped coverage."
  - "Run bun test apps/docs/tests/downloads.spec.ts --bail with local pinned browser when available, using deterministic fixture relative to clock and actual export JSON; prove fresh/old visual status, associated assets and provider filter. Run bun run typecheck and bun run validate."

## acceptance

- Run bun test libs/package-downloads/tests/downloads-cli.spec.ts tools/scripts/package/downloads-collect.spec.ts --bail with old snapshot at 48h boundary, stale count preserved, missing stays missing, shared CLI query equality, exact project tag selection and scoped coverage.
- Run bun test apps/docs/tests/downloads.spec.ts --bail with local pinned browser when available, using deterministic fixture relative to clock and actual export JSON; prove fresh/old visual status, associated assets and provider filter. Run bun run typecheck and bun run validate.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-20T09:47:20.257Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-af24ffd5-all-G3/work"}
