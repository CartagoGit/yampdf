---
id: x-df8c1111
title: "Regenerate SDK API snapshots for bounded catalog inspection"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-15
delendai-version: 0.4.27
createdAt: 2026-12-15T13:15:18.449Z
shipped-in:
  - "0ded9f46c0be"
---

# x-df8c1111 — Regenerate SDK API snapshots for bounded catalog inspection

## goal

Certify the Go, .NET, and Java public API projections and their release classifications after catalog inspection landed.

## why

GitHub pr run 49514300685 rejected the exact v0.30.0 candidate at its SDK API snapshot check. The pinned generator confirms that compiled Go, .NET and Java bindings each contain additional public catalog symbols.

## non-goals

- Change any public SDK implementation or bypass the hosted gate.

## slices

- global_gate: none

### S1 — Refresh all three generated snapshots and verify release impact
- **Status**: done
- **Files**: `product/yampdf/bindings/go/api.snapshot.json`, `product/yampdf/bindings/dotnet/api.snapshot.json`, `product/yampdf/bindings/java/api.snapshot.json`
- **Gate**: none
- **Decisions**: Use the existing pinned multi-SDK generator. Release manifests and changelogs, if affected by corrected API classifications, belong to a separate mechanical preparation step.
- acceptance:
  - "Run `bun run release:sdk-api-snapshot --check` on the exact candidate in the network-disabled toolbox. Confirm the only tracked changes are generated Go, .NET, and Java API snapshots and existing symbols are preserved."
  - "Run `bun test tools/scripts/release/engine/tests --bail` and `bun run release:plan --json` to record the exact release impact before promotion."
- ledger: {"activeMs":62394,"agent":"gpt-6-luna","at":"2026-12-15T13:19:17.394Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-df8c1111-S1/certify-sdk-api-snapshots","wallMs":62394}
- shipped-in: `0ded9f46c0be`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at 0ded9f46c0be, validate exit 0 and tests 182/182 claimed, no recorded run cited; acceptance 2/2: (1) bun run release:sdk-api-snapshot --check exited 0; git status was clean and candidate diff contained only Go, .NET, and Java api.snapshot.json files; generated… (2) bun test tools/scripts/release/engine/tests --bail exited 0 with 182 pass and 0 fail; bun run release:plan --json exited 0 and reported target 8236edb0, projec… — Independent gpt-5.6-luna review in owned worktree. Exact candidate 0ded9f46c0be reviewed; no implementation files changed beyond the three generated snapshots. Snapshot check passed, release engine tests 182/182 passed, and release plan was blocker-free. Review approval only; review finish intentionally withheld for coordinator.

## acceptance

- Run `bun run release:sdk-api-snapshot --check` on the exact candidate in the network-disabled toolbox. Confirm the only tracked changes are generated Go, .NET, and Java API snapshots and existing symbols are preserved.
- Run `bun test tools/scripts/release/engine/tests --bail` and `bun run release:plan --json` to record the exact release impact before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-15T13:15:24.709Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-df8c1111-all-G2/work"}
