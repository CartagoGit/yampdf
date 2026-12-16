---
id: c-944282c7
title: "Refresh alpha release notes for the verified render fixes"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T00:02:04.045Z
shipped-in:
  - "c82c3444c1d161cadaa86257231105aa80ee8461"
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
- **Status**: done
- **DependsOn**: [x-c5250b36 S1, x-c5250b36 S2]
- **Files**: `CHANGELOG.md`, `product/yampdf/core/CHANGELOG.md`
- **Gate**: none
- **Decisions**: Recompute from the exact integration source after both independent verdicts land. Keep the existing alpha and component versions when the Release Engine chooses them.
- acceptance:
  - "Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --json` and verify the Git diff contains the two renderer corrections in project and core notes, keeps the rest of the version ledger stable, and leaves no unscoped edits."
  - "Run `bun run validate`, `bun test tools/scripts/release/engine/tests --bail`, and repeat the preparation after the generated commit to require a clean Git tree."
- ledger: {"activeMs":115135,"agent":"gpt-6.2-sol","at":"2026-12-16T00:05:38.135Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-944282c7-S1/refresh-alpha-release-notes-for-the-verified","wallMs":115135}
- shipped-in: `de890e84f149`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c82c3444c1d1, validate exit 0 and tests 199/199 claimed, no recorded run cited; acceptance 2/2: (1) Independently verified the exact generated project and core diffs add only Preserve template margins when setting page size and Enforce offline policy and recy… (2) Standalone delendai validate passed with exit 0 in the owned review worktree. The archived independent Release Engine suite reports 199 pass, 0 fail and 1184 e… — Approved on exact merge c82c3444c1d161cadaa86257231105aa80ee8461. The canonical x-c5250b36 S1 commit 0d792488d and S2 commit 06d6b9759 are represented by the two exact changelog bullets. The only merge changes beyond the proposal move are CHANGELOG.md and product/yampdf/core/CHANGELOG.md.

## acceptance

- Run `bun tools/scripts/release/engine/prepare.script.ts --prerelease=alpha --json` and verify the Git diff contains the two renderer corrections in project and core notes, keeps the rest of the version ledger stable, and leaves no unscoped edits.
- Run `bun run validate`, `bun test tools/scripts/release/engine/tests --bail`, and repeat the preparation after the generated commit to require a clean Git tree.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T00:02:09.580Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-944282c7-all/work"}
