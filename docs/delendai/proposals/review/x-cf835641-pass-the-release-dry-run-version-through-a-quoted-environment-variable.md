---
id: x-cf835641
title: "Pass the release dry-run version through a quoted environment variable"
kind: fix
status: review
type: proposal
track: security
date: 2026-12-11
delendai-version: 0.4.19
createdAt: 2026-12-11T09:28:04.202Z
---

# x-cf835641 — Pass the release dry-run version through a quoted environment variable

## goal

The owner-dispatched release dry-run compares its requested version to package.json as data.

## why

The workflow currently interpolates its dispatch input into the shell script source. An environment binding keeps the comparison and diagnostic independent of the shell grammar while preserving the existing version gate.

## non-goals

- Keep the dispatch-only trigger, version comparison and Git-only release flow unchanged.

## slices

- global_gate: none

### S1 — Read the dispatch version using one quoted shell variable
- **Status**: pending
- **Files**: `.github/workflows/release.yml`
- **Gate**: lint
- **Decisions**: Bind the input in the Version consistency step environment. Compare and report it via a quoted shell expansion. Keep artifact naming and the repository release authority unchanged.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass."
  - "`git diff --check` passes and the Version consistency run block uses the quoted environment variable for both comparison and diagnostic."
- ledger: {"activeMs":95333,"agent":"gpt-6.2-sol","at":"2026-12-11T09:50:31.333Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-cf835641-S1/bind-release-dry-run-input-as-data","wallMs":95333}
- shipped-in: `b70950442e3f`

## acceptance

- `bun tools/scripts/ci/workflows.script.ts` and `bun run validate` pass.
- `git diff --check` passes and the Version consistency run block uses the quoted environment variable for both comparison and diagnostic.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-11T09:28:07.507Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-cf835641-all-G4/bind-release-dry-run-input-as-data"}
