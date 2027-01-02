---
id: x-4834f7ed
title: "Restore package downloads collector provenance fixtures"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T06:38:35.992Z
shipped-in:
  - "2533987b0942cb9e2decb9b7b33193218440d7bb"
---

# x-4834f7ed — Restore package downloads collector provenance fixtures

## goal

Restore the collector workflow by exercising valid ledger fixtures with exact package release provenance.

## why

GitHub Actions 52464909834 fails before collecting statistics. Two downloads collector tests inject a release state without the mandatory versions map and omit source commits for positive fixtures. Both fail locally. Historical tagged ledgers already carry the versions map.

## non-goals

- Changing runtime catalog rules, accepting incomplete ledgers, modifying a published package, changing public statistics or forcing a version.

## slices

- global_gate: none

### S1 — Supply required component versions and source commits in test fixtures
- **Status**: done
- **Files**: `tools/scripts/package/downloads-collect.spec.ts`
- **Gate**: type
- **Decisions**: Restore required state fields in the synthetic tests. Keep the existing assertions for exact provenance, older published receipt and no Git-only package claim; do not make catalog resolution tolerate malformed ledger input.
- acceptance:
  - "Run `bun test tools/scripts/package/downloads-collect.spec.ts --bail`, `bun test libs/package-downloads/tests/downloads-cli.spec.ts --bail`, `bun run typecheck` and `bun run validate`."
  - "Run `gh run view` against the next read-only package downloads workflow and verify collection or report any separately identified provider failure with exact evidence."
- shipped-in: `104eafb6027b`
- ledger: {"activeMs":131948,"agent":"gpt-6.2-sol","at":"2026-12-29T06:44:42.948Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-4834f7ed-S1/restore-package-downloads-collector-provenance","wallMs":131948}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 2533987b0942, validate exit 0 and tests 37/37 claimed, no recorded run cited; acceptance 2/2: (1) On the refreshed review unit after merging current origin/develop at 1f140dbc667eb5ff98f3d885363cbf465920c698: downloads-collect tests exited 0 (10 pass); down… (2) Read-only `gh run view 52466973461` reports attempt 1, head 2533987b0942cb9e2decb9b7b33193218440d7bb, completed/success; its collect job finished in 15s and al…

## acceptance

- Run `bun test tools/scripts/package/downloads-collect.spec.ts --bail`, `bun test libs/package-downloads/tests/downloads-cli.spec.ts --bail`, `bun run typecheck` and `bun run validate`.
- Run `gh run view` against the next read-only package downloads workflow and verify collection or report any separately identified provider failure with exact evidence.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T06:38:45.407Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-4834f7ed-all/work"}
