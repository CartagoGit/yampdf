---
id: d-fb76637d
title: "Clarify standalone Rust CLI evidence wording"
kind: docs
status: in-progress
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:21:00.312Z
---

# d-fb76637d — Clarify standalone Rust CLI evidence wording

## goal

Make the Rust CLI evidence claim match the public consumer proof environment.

## why

The CLI proof runs in a toolbox image that contains Node and Bun; it proves the CLI flow does not invoke them, not that they are absent from the environment.

## non-goals

- Do not change the Rust CLI, consumer proof, workflow, registry receipt, or release ledger.

## slices

- global_gate: none

### S1 — Correct the CLI runtime wording
- **Status**: pending
- **Files**: `docs/delendai/evidence/crates-public-0.17.1.md`
- **Gate**: lint
- **Decisions**: Use wording that reports no Node or Bun invocation, without claiming their absence from the toolbox environment.
- acceptance:
  - "Correct docs/delendai/evidence/crates-public-0.17.1.md to say the standalone CLI ran without invoking Node or Bun, then run `bun run validate`."

## acceptance

- Correct docs/delendai/evidence/crates-public-0.17.1.md to say the standalone CLI ran without invoking Node or Bun, then run `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-28T00:21:08.699Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/d-fb76637d-all-G2/work"}
