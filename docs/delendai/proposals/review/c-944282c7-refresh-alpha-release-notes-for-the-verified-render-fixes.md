---
id: c-944282c7
title: "Refresh alpha release notes for the verified render fixes"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T00:02:04.045Z
---

# c-944282c7 — Refresh alpha release notes for the verified render fixes

## goal

Refresh the project and core changelogs mechanically after the render policy and page-margin fixes are reviewed.

## why

The alpha candidate already carries the 0.33.0-alpha.1 project and component versions. Running the Release Engine on a rehearsal tree containing both renderer fixes refreshed only the project and Rust core changelogs. The change report lists version changes, so verify actual Git file changes and retain the generated source evidence.

## non-goals

- Bump versions by hand, change lifecycle stage, publish packages or deploy.

## slices

- global_gate: none

### S1 — Generate exact alpha changelogs for reviewed render behavior
- **Status**: review
- **DependsOn**: [x-c5250b36 S1, x-c5250b36 S2]
- **Files**: `CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`
- **Gate**: none
- **Decisions**: Recompute from the exact integration source after both independent verdicts land. Keep the existing alpha and component versions when the Release Engine chooses them.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --json` and verify the Git diff contains the two renderer corrections in project and core notes, keeps the rest of the version ledger stable, and leaves no unscoped edits."
  - "Run `bun run validate`, `bun test tools/scripts/release/engine/tests --bail`, and repeat the preparation after the generated commit to require a clean Git tree."
- ledger: {"activeMs":115135,"agent":"gpt-6.2-sol","at":"2026-12-16T00:05:38.135Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-944282c7-S1/refresh-alpha-release-notes-for-the-verified","wallMs":115135}
- shipped-in: `de890e84f149`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --json` and verify the Git diff contains the two renderer corrections in project and core notes, keeps the rest of the version ledger stable, and leaves no unscoped edits.
- Run `bun run validate`, `bun test tools/scripts/release/engine/tests --bail`, and repeat the preparation after the generated commit to require a clean Git tree.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T00:02:09.580Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-944282c7-all/work"}
