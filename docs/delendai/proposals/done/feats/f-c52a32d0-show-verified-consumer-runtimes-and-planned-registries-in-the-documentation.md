---
id: f-c52a32d0
title: "Show verified consumer runtimes and planned registries in the documentation"
kind: feat
status: done
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T20:58:15.407Z
shipped-in:
  - "c0230952e49142219a26b5793885fc23af026701"
---

# f-c52a32d0 — Show verified consumer runtimes and planned registries in the documentation

## goal

Let users look up each SDK runtime floor, verified consumer versions, and actual or planned distribution destination on the bilingual static documentation site.

## why

The public distribution data service currently reads only support status, target count and binding count from support-matrix.json. It drops runtimeVersions, and a null release registry displays as Local only even for Go, NuGet and Maven candidates whose planned destinations are recorded in releases/distribution.json. Keep current Git release and registry publication state distinct as adopters choose their language.

## non-goals

- Publishing packages or turning on Pages
- Duplicating registry names, versions or support data in translations
- Treating a local rehearsal as registry publication

## slices

- global_gate: none

### S1 — Render runtime and destination evidence from the existing catalogs
- **Status**: done
- **Files**: `apps/docs/src/data/distribution.service.ts`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: type
- **Decisions**: Read runtimeVersions and planned destinations once at site generation, matching the current release component IDs to their support entries. Render language-specific UI labels with unchanged factual values from the catalogs. Preserve independent fields for Git release, registry publication and planned destination. Keep the table usable at mobile widths.
- acceptance:
  - "`bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves that Go and NuGet show their runtime floors and rehearsed versions on both locales and that the planned registry label never implies publication."
  - "`bun run validate` passes with the same catalogs as the source for registry status and runtimes."
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @791140e
- ledger: {"activeMs":86052,"agent":"gpt-6.2-sol","at":"2026-12-12T21:02:55.052Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-c52a32d0-S1/show-verified-consumer-runtimes-and-planned","wallMs":86052}
- shipped-in: `30d07dad0d05`
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @791140e
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @791140e
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @791140e
- review-log: approved by gpt-5.6-luna — verified at c0230952e491, validate exit 0 and tests 10/10 claimed, no recorded run cited; acceptance 2/2: (1) Independent exact-worktree run passed 10/10 tests with 69 assertions; distribution tests verify Go, dotnet, and Java runtime profiles, null publication state, … (2) Independent exact-worktree `bun run validate` exited 0 with `validate: PASS`; implementation reads support-matrix runtimeVersions and releases/distribution can… — Independent gpt-5.6-luna review of exact delivery c0230952e49142219a26b5793885fc23af026701. Reviewed all six declared files and source catalogs. Runtime alias mapping (TS -> JavaScript + TypeScript declarations; direct Go/.NET/Java IDs) is explicit, bilingual labels are localized, planned registry is visibly labeled without changing publication state, and responsive grid styles are scoped. No actionable findings.

## acceptance

- `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves that Go and NuGet show their runtime floors and rehearsed versions on both locales and that the planned registry label never implies publication.
- `bun run validate` passes with the same catalogs as the source for registry status and runtimes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T20:58:21.914Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-c52a32d0-all/work"}
