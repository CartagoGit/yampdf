---
id: c-92baf2a9
title: "Record the partial v0.58.0 public distribution qualification"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T06:42:57.322Z
shipped-in:
  - "1f140dbc667eb5ff98f3d885363cbf465920c698"
---

# c-92baf2a9 — Record the partial v0.58.0 public distribution qualification

## goal

Preserve the exact v0.58.0 public npm and Go execution evidence alongside the observed missing release versions.

## why

The release-wide v0.58.0 report remains incomplete. The exact Linux npm and Go consumer checks and the separate five-target npm run provide durable partial evidence without satisfying the alpha criterion or changing the status of f-3201dc8b.

## non-goals

- Changing runtime code, the release ledger, npm or another public registry, the project lifecycle, or the all-ecosystems public distribution requirement.

## slices

- global_gate: none

### S1 — Add the already checked public evidence to the release matrix notes
- **Status**: done
- **DependsOn**: [c-a0a2c0d6]
- **Files**: `docs/delendai/evidence/public-distribution-matrix.md`
- **Gate**: none
- **Decisions**: Apply the reviewed documentation patch from the v0.58.0 checkpoint. Record the exact project and ledger SHAs, scope of physically disconnected Linux checks, separate hosted npm matrix, missing channel versions, and both retained evidence digests.
- acceptance:
  - "Run `sha256sum .cache/yampdf/checkpoints/release-0.58.0/alpha-exact-live-c97eee94f.json .cache/yampdf/checkpoints/release-0.58.0/alpha-exact-public-registry-observations.json` and compare both output digests to the recorded evidence."
  - "Run `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/downloads.spec.ts`, `bun run validate` and `git diff --check`. The shipped diff only updates the public distribution evidence document and retains the incomplete alpha qualification status."
- shipped-in: `9a8d0dbc7d52`
- ledger: {"activeMs":368941,"agent":"gpt-6.2-sol","at":"2026-12-29T06:56:10.941Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-92baf2a9-S1/record-the-partial-v0-58-0-public-distribution","wallMs":368941}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- criterion-evidence: 2 pass apps/docs/tests/distribution.spec.ts,apps/docs/tests/downloads.spec.ts @9143e2a
- review-log: approved by gpt-6-luna — verified at 1f140dbc667e, validate exit 0 and tests 23/23 claimed, no recorded run cited; acceptance 2/2: (1) sha256sum returned 37323945ad4ba7fb8453d0a8dc16b43a5b30e3603fea96bbf1fb55058c9eb712 and 488c104a0b6af045f21acc188f94245ab21c0f6271c3043048b6979f91e6b795; both … (2) In the current named review unit, Docs tests exited 0 (23 pass, 0 fail), validate exited 0 and git diff --check exited 0. The delivered implementation commit 9…

## acceptance

- Run `sha256sum .cache/yampdf/checkpoints/release-0.58.0/alpha-exact-live-c97eee94f.json .cache/yampdf/checkpoints/release-0.58.0/alpha-exact-public-registry-observations.json` and compare both output digests to the recorded evidence.
- Run `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/downloads.spec.ts`, `bun run validate` and `git diff --check`. The shipped diff only updates the public distribution evidence document and retains the incomplete alpha qualification status.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T06:43:02.543Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-92baf2a9-all/work"}
