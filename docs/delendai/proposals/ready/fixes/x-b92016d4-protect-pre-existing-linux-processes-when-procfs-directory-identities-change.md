---
id: x-b92016d4
title: "Protect pre-existing Linux processes when procfs directory identities change"
kind: fix
status: ready
type: proposal
track: quality
date: 2027-01-02
delendai-version: 0.6.5
createdAt: 2027-01-02T05:20:32.607Z
---

# x-b92016d4 — Protect pre-existing Linux processes when procfs directory identities change

## goal

Keep a pre-existing process with a matching marker out of native monitor cleanup, including under memory pressure.

## why

A live native helper test lost its sibling process within two seconds of a 15 second sleep. Repeating the suite passed. The monitor currently treats a missing or changed directory inode as permission to consider a previously seen process new.

## non-goals

- Do not change private worker frames, extend deadlines, log process information or disable cleanup of owned descendants.

## slices

- global_gate: none

### S1 — Check process age before trusting ownership evidence after procfs churn
- **Status**: pending
- **DependsOn**: [v-fd20d74d]
- **Files**: `libs/native/native.helper.ts`, `tools/scripts/rust/native.helper.spec.ts`
- **Gate**: type
- **Decisions**: Keep the cheap snapshot for unrelated processes, verify ambiguous identities using process birth time, and explicitly exercise lost inode evidence on a pre-existing sibling and an escaped descendant.
- acceptance:
  - "Run `bun test tools/scripts/rust/native.helper.spec.ts` with a deterministic regression for unstable or unavailable procfs identity. Prove the existing sibling survives and a detached child without a marker is removed."
  - "Run `bun test apps/preview/tests/preview.spec.ts -t 'native auxiliary'` plus `bun run typecheck`, `bun run validate` and `git diff --check`."

## acceptance

- Run `bun test tools/scripts/rust/native.helper.spec.ts` with a deterministic regression for unstable or unavailable procfs identity. Prove the existing sibling survives and a detached child without a marker is removed.
- Run `bun test apps/preview/tests/preview.spec.ts -t 'native auxiliary'` plus `bun run typecheck`, `bun run validate` and `git diff --check`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.3-astra","at":"2027-01-02T05:20:41.727Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.3-astra/x-b92016d4-all-G2/monitor-birth"}
