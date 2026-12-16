---
id: f-818ca020
title: "Share verified package download statistics between the CLI and Pages"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T03:24:56.603Z
shipped-in:
  - "6de9d4ec6db4"
  - "311212da16175b7063193a55d9fd96ca88be796f"
---

# f-818ca020 — Share verified package download statistics between the CLI and Pages

## goal

Expose real distribution activity for YamPdf packages through a shared versioned dataset, a yampdf downloads command, and a static Pages dashboard with per-package detail.

## why

YamPdf now has a publicly published npm package and plans additional registry destinations. The owner wants true observed download data in the CLI and on Pages without maintaining separate counts or adding document telemetry. Registries report different events and coverage. npm documents package time series and a seven-day per-version window, NuGet reports package and version totals, GitHub exposes release asset counters, and PyPI, crates.io, Packagist, Maven Central and Go require source-specific capability and availability checks.

A public probe resolved `yampdf@0.11.4` from npm while its weekly statistics endpoint returned HTTP 404. Treat that combination as a published package with unreported statistics, never as zero downloads.

## non-goals

- Counting people, installs, active users, or private documents from registry requests; combining registries into a unique-usage total.
- Adding client telemetry, trackers, mandatory services, paid data access or deployments; scraping registry HTML or inventing missing metrics.
- Publishing any new SDK or Pages deploy as part of this proposal.

## slices

- global_gate: none

### S1 — Define the canonical package identity and download evidence model
- **Status**: done
- **Files**: `new:libs/package-downloads`, `new:tools/scripts/package/downloads-collect.script.ts`, `new:tools/scripts/package/downloads-collect.spec.ts`
- **Gate**: type
- **Decisions**: Resolve package IDs, current public release and destination links from releases/components.json, releases/state.json and the distribution catalog. Join immutable version history when x-422fe192 ships. First adapters use official npm statistics and GitHub Release assets read-only with explicit source keys. Model package, version and native asset counts separately. Define UTC start/end, interval, observedAt, confirmed complete days, source unit, coverage, provenance and digest. Support explicit zero, not yet published, unreported, stale, unavailable, partial and limited history. Provider-derived data may show total, daily or weekly windows, previous equal-window change, day peaks, eligible version shares and native platform counts only when the source provides those semantics. Treat dates, eventual consistency, counter decreases and resets explicitly. Plan optional public adapters for NuGet, crates.io and Packagist only after package identity and coverage are verified. The current static Composer feed does not inherit Packagist counters. PyPI may use public aggregated BigQuery evidence only with authorized no-cost access. Maven namespace totals and Go module metadata do not imply per-package counts. Sources: https://github.com/npm/registry/blob/main/docs/download-counts.md, https://docs.github.com/en/rest/releases/assets, https://learn.microsoft.com/en-us/nuget/api/search-query-service-resource, https://docs.pypi.org/about/pypi-statistics/, https://packagist.org/apidoc, https://static.crates.io/archive/version-downloads/, https://central.sonatype.org/publish/publish-portal-insights/, https://proxy.golang.org/.
- acceptance:
  - "`bun test tools/scripts/package/downloads-collect.spec.ts --bail` verifies daily windows, exact identity and provenance, reportable zero, stale or absent states, partial version coverage, counter resets and no cross-source double counting."
- criterion-evidence: 1 pass tools/scripts/package/downloads-collect.spec.ts @55c327d
- ledger: {"activeMs":1109520,"agent":"openai-gpt-6","at":"2026-12-14T04:24:53.520Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/openai-gpt-6/f-818ca020-S1/share-verified-package-download-statistics","wallMs":2001520}
- shipped-in: `6de9d4ec6db4`
- review-state: done
- review-implementer: openai-gpt-6
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass tools/scripts/package/downloads-collect.spec.ts @55c327d
- review-log: approved by mai-code-2-flash — verified at 6de9d4ec6db4, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g36): exit 0 with 10 pass, 0 fail, 65 expect() calls (634ms) — the daily-window, exa… — Gate type also green in the same worktree: bun run typecheck exit 0 (bun x tsc --noEmit), bun run validate exit 0 with verdict "validate: PASS". Non-goals hold: downloads model stays evidence-only (no publishing), the collector writes no network state beyond the declared sources.

### S2 — Provide one bounded refresh pipeline and the public CLI command
- **Status**: done
- **DependsOn**: [S1]
- **Files**: `new:.github/workflows/package-downloads.yml`, `apps/yampdf/src/yampdf.script.ts`, `new:libs/package-downloads/downloads-cli.service.ts`, `libs/package-downloads/downloads.model.ts`, `libs/package-downloads/downloads.service.ts`, `new:libs/package-downloads/tests/downloads-cli.spec.ts`, `product/yampdf/bindings/ts/src/worker-provision.script.ts`, `tools/scripts/package/downloads-collect.script.ts`
- **Gate**: type
- **Decisions**: Expose yampdf downloads with --package, --registry, --days, --version, --json and --snapshot support in the installed npm binary and local runner through one parser/formatter. Preserve setup and render behavior and Node compatibility. Read last verified dataset by default, support explicit offline local snapshots, and expose source, exact date range and data age in both output formats. A bounded scheduled or manually dispatched read-only collector applies retry-after, ETags only to single-response npm endpoints, response size limits, 90-day history retention based on original observation time, idempotent merge and last-good retention per provider; GitHub release asset pages are refetched unconditionally and accepted only after the complete paginated scan validates. Refresh independent of package downloads or the Pages deployment, never fetch a tarball merely to count it. Deployments remain under the project release policy. Use stable manifest and evidence hashes and retain verified history from the previous collection when within retention. No write permission on registries or production sites.
- acceptance:
  - "`bun test libs/package-downloads/tests/downloads-cli.spec.ts --bail` proves filtering, JSON and human parity, explicit and offline snapshot use, no worker startup for the command, and preserved setup behavior."
- shipped-in: `cb5ba7a16c55`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 311212da1617, validate exit 0 and tests 9/9 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the review worktree: exit 0 with 9 pass, 0 fail, 44 expect() calls (3.24s) — the filtering, JSON/human output parity, explicit and o… — Gate type green in the same worktree: bun run typecheck exit 0, bun run validate exit 0 with verdict "validate: PASS". Non-goals hold: the CLI is read-only against declared snapshots, bounded refresh only, no worker startup in the command path.

### S3 — Deliver the package downloads app and Pages dashboard surface
- **Status**: done
- **DependsOn**: [S2]
- **Files**: `new:apps/downloads`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `new:apps/docs/tests/downloads.spec.ts`, `releases/components.json`, `bun.lock`, `libs/package-downloads/downloads-cli.service.ts`, `libs/package-downloads/downloads.registry.ts`, `new:libs/package-downloads/downloads-query.service.ts`, `.github/workflows/docs.yml`, `releases/compatibility.json`
- **Gate**: type
- **Decisions**: Use Preact and the shared navigation, theme, locale and style primitives associated with Benchmarks Studio f-b2fa9836. Provide one home dashboard with links to Docs, Preview, Benchmarks, Downloads and the available PDF review surface. Reuse the existing Preview review capability until a standalone Review surface owns it. Render generated static paths and per-package detail with correct registry and release deep links, supported date ranges, version and platform filters where available, a responsive chart with an accessible text table, and export of exactly the displayed dataset. Preserve EN/ES and theme across surfaces. Show limits and data age near each value with no fake or hard-coded usage totals. Collector snapshots are the only source; an unavailable feed must leave a usable static page and an explicit status. Version the Downloads app independently in the release matrix and write its changelog through the Release Engine. Use BEM Sass nesting with &__ and &-- and shared transition and reduced-motion behavior.
- acceptance:
  - "`bun test apps/docs/tests/downloads.spec.ts --bail` proves a fixture-backed Pages build consumes exactly the CLI snapshot, supports scoped routes and deep links, preserves theme and locale, and displays measured, unavailable, stale and unpublished states."
- criterion-evidence: 1 pass apps/docs/tests/downloads.spec.ts @5a6957a
- ledger: {"activeMs":1398944,"agent":"gpt-6-luna","at":"2026-12-14T06:07:32.944Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-818ca020-S3/downloads-dashboard","wallMs":1398944}
- shipped-in: `6de9d4ec6db4`
- criterion-evidence: 1 pass apps/docs/tests/downloads.spec.ts @5a6957a
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/docs/tests/downloads.spec.ts @5a6957a
- criterion-evidence: 1 pass apps/docs/tests/downloads.spec.ts @5a6957a
- review-log: approved by mai-code-2-flash — verified at 6de9d4ec6db4, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 1/1: (1) Ran exactly as declared in the review worktree: exit 0 with 2 pass, 0 fail, 19 expect() calls (245ms) — the fixture-backed Pages build consuming exactly the CL… — Gate type green in the same worktree: bun run typecheck exit 0, bun run validate exit 0 with verdict "validate: PASS". Non-goals hold: the dashboard is a static Pages surface over the CLI snapshot, no live querying, i18n keys stay en/es parity as declared.

## acceptance

- `bun test tools/scripts/package/downloads-collect.spec.ts --bail` verifies daily windows, exact identity and provenance, reportable zero, stale or absent states, partial version coverage, counter resets and no cross-source double counting.
- `bun test libs/package-downloads/tests/downloads-cli.spec.ts --bail` proves filtering, JSON and human parity, explicit and offline snapshot use, no worker startup for the command, and preserved setup behavior.
- `bun test apps/docs/tests/downloads.spec.ts --bail` proves a fixture-backed Pages build consumes exactly the CLI snapshot, supports scoped routes and deep links, preserves theme and locale, and displays measured, unavailable, stale and unpublished states.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T03:25:02.921Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/f-818ca020-all-G2/work"}
