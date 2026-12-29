---
id: c-43d53cd4
title: "Record recovered public distribution proofs against their original promotions"
kind: chore
status: ready
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.54
createdAt: 2026-12-29T15:36:24.980Z
---

# c-43d53cd4 — Record recovered public distribution proofs against their original promotions

## goal

Reconcile the pinned pre-alpha package ledger with the successful protected publishers and verified public consumers.

## why

The recovered native archive and registry releases use multiple original promotions. Without verified evidence the ledger cannot confirm the exact released package even after it becomes publicly installable.

## non-goals

- No changes to package versions, production deployment, unauthenticated ledger edits or retries of successful registry submissions.

## slices

- global_gate: none

### S1 — Capture proof from the protected workflow and independent public consumers
- **Status**: pending
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/registry-recovery-0.59.0.md`
- **Gate**: type
- **Decisions**: Record native shared C and C++ proof, Rust, Python, Java and .NET only when admitted by their canonical read-back tools. Preserve historical receipts and retain pending lanes explicitly.
- acceptance:
  - "Run `bun run validate` and verify each immutable receipt against the protected workflow, digest and original component tag."
  - "Run `git diff --check` and confirm unrelated publication history and version plans remain unchanged."

## acceptance

- Run `bun run validate` and verify each immutable receipt against the protected workflow, digest and original component tag.
- Run `git diff --check` and confirm unrelated publication history and version plans remain unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2026-12-29T15:36:34.563Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/c-43d53cd4-all/certified-distribution-receipts"}
