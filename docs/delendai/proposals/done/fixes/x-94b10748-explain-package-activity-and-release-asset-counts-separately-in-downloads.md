---
id: x-94b10748
title: "Explain package activity and release asset counts separately in Downloads"
kind: fix
status: done
type: proposal
track: downloads
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:53:58.004Z
shipped-in:
  - "5dbbad4b3874"
---

# x-94b10748 — Explain package activity and release asset counts separately in Downloads

## goal

Make the Downloads overview and package details distinguish registry package activity from GitHub release asset counters, their sources, periods, and provenance.

## why

The current page puts package and release asset observations into one filtered table. Registry reports can be daily or version-specific, while GitHub asset counters are cumulative per release file. Their values do not describe the same event or time window and must not be added together. The overview also needs a clear path to package details with the official registry identity and the release source that produced each observed counter.

## non-goals

- Changing collector data, counter values, registry adapters, or cross-source arithmetic.
- Adding Pages routes, app-shell layout, shared navigation, header, footer, or theme migration.
- Publishing a package, deploying Pages, or changing registry state.

## slices

- global_gate: none

### S1 — Separate package activity from release asset activity in the Downloads surface
- **Status**: done
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/styles/downloads.scss`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: e2e
- **Decisions**: Present the all-packages overview separately from each package detail route, with localized EN/ES package names, publication status, and official registry links. Keep daily or version registry measurements grouped by provider and level. Present GitHub release asset counters in a separately named section that identifies the project release tag, asset filename, cumulative interval, observation time, provider URL, and response digest when present. Never add counts across registries, observation levels, or time intervals. Preserve current filters and exact filtered JSON export. Reuse shared app-shell semantic classes and theme tokens for cards, surfaces, links, focus, and color; do not introduce app-specific palette literals. Test both locales and responsive browser views with mixed registry and release-asset fixtures, including unavailable and unreported states.
- acceptance:
  - "`bun test apps/docs/tests/downloads.spec.ts --bail` proves that EN/ES overview and package detail views separate registry activity from GitHub release asset counters, show source and observation provenance with each distinct period, preserve missing states and package navigation, never combine incomparable counts, preserve filters and export, and fit desktop and mobile viewports."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/docs/tests/downloads.spec.ts @b9c5d82
- ledger: {"activeMs":816276,"agent":"gpt-6-luna","at":"2026-12-14T23:20:15.276Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-94b10748-all/downloads-activity-provenance-ux","wallMs":1570276}
- shipped-in: `5dbbad4b3874`
- criterion-evidence: 1 fail apps/docs/tests/downloads.spec.ts @b9c5d82
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 fail apps/docs/tests/downloads.spec.ts @b9c5d82
- criterion-evidence: 1 fail apps/docs/tests/downloads.spec.ts @b9c5d82
- review-log: approved by mai-code-2-flash — verified at 5dbbad4b3874, validate exit 0 and tests 2/2 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the g97 review worktree at the tree containing delivery 5dbbad4b3874 (ancestor of HEAD) with the pinned managed engine provisioned, … (2) Both ran exactly as declared in the same worktree: exit 0 — bun run typecheck and bun run validate ('validate: PASS'). — Delivery 5dbbad4b3874 verified across downloads-view.component.tsx, downloads-copy.constant.ts, downloads.scss and the docs downloads spec: package activity and GitHub release-asset activity are presented separately with provenance, localized names, official links and shared app-shell tokens. All gates first-attempt green at the delivery tree. No defects in the delivery.

## acceptance

- `bun test apps/docs/tests/downloads.spec.ts --bail` proves that EN/ES overview and package detail views separate registry activity from GitHub release asset counters, show source and observation provenance with each distinct period, preserve missing states and package navigation, never combine incomparable counts, preserve filters and export, and fit desktop and mobile viewports.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T22:54:05.434Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-94b10748-all/downloads-activity-provenance-ux"}
