---
id: c-4b4be3aa
title: "Record the certified YamPdf 0.45.0 Git release and archive evidence"
kind: chore
status: in-progress
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T21:17:00.192Z
---

# c-4b4be3aa — Record the certified YamPdf 0.45.0 Git release and archive evidence

## goal

Integrate the exact protected main promotion into develop and record the independently versioned Git release and evidence.

## why

PR 88 merged the certified pre-alpha candidate. The Release Engine records Git release identity separately from public registry availability and independent consumer qualification.

## non-goals

- No registry writes or production deployment from this ledger unit.
- No registry publication receipt derived solely from a Git tag, private rehearsal or successful workflow dispatch.

## slices

- global_gate: none

### S1 — Reconcile the exact main promotion and release-wide distribution evidence
- **Status**: pending
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.45.0.md`
- **Gate**: none
- **Decisions**: Import the validated main merge into the owned unit and record the annotated origin project and component tags with the Release Engine. Verify that npm-only scope defers registry resolver aliases and preserves historical publication receipts. Record private and public evidence separately.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=c862e0576b63af9409e3904d8f2c87fba92885e7 --tag=v0.45.0` against the exact tagged promotion and verify component versions, scope and preserved registry evidence."
  - "Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.45.0` to validate the ledger and show pending public channels without inferring publication."

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=c862e0576b63af9409e3904d8f2c87fba92885e7 --tag=v0.45.0` against the exact tagged promotion and verify component versions, scope and preserved registry evidence.
- Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.45.0` to validate the ledger and show pending public channels without inferring publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T21:17:07.506Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-4b4be3aa-all-G4/record-0-45-0-git-release"}
