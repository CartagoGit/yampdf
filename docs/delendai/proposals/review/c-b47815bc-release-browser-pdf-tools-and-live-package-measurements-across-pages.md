---
id: c-b47815bc
title: "Release browser PDF tools and live package measurements across Pages"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T00:29:52.286Z
---

# c-b47815bc — Release browser PDF tools and live package measurements across Pages

## goal

Qualify the numeric alpha release with local PDF operations, a localized guide, paired benchmarks, live counters, and aligned navigation.

## why

The published workspace cannot use the new browser worker or refresh registry counters until all affected components have versioned release notes and the Pages handoff.

## non-goals

- Do not republish unchanged SDKs or change lifecycle stage.

## slices

- global_gate: none

### S1 — Generate and verify application changelogs, versions and distribution compatibility
- **Status**: review
- **DependsOn**: [c-04bd9c54, c-6c534df9, f-4b4bb126, f-8ad1c332, f-ab507773, f-c2c59daf, f-e156104b, f-e58f6789, f-efe221d3, x-7f9150c9, x-84e1f395, x-be8808e7]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`, `apps/external-mcp/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use the Release Engine without suffixes, confirm unchanged package receipts, exact hosted checks and the protected promotion route. Release each app through its tag and Pages handoff.
- acceptance:
  - "Run `bun run validate` and confirm that two release preparations produce identical changes and no SDK release."
  - "Run `bun test tools/scripts/release/engine/tests` with numeric alpha, public distribution and compatibility checks."
- shipped-in: `562734efa760`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun run validate` and confirm that two release preparations produce identical changes and no SDK release.
- Run `bun test tools/scripts/release/engine/tests` with numeric alpha, public distribution and compatibility checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":263267,"agent":"gpt-6.3-astra","at":"2026-12-31T00:29:55.592Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-b47815bc-all/workspace-release","wallMs":263267}
