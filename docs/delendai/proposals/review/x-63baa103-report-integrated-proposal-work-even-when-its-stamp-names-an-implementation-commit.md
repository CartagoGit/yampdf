---
id: x-63baa103
title: "Report integrated proposal work even when its stamp names an implementation commit"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-13
delendai-version: 0.4.20
createdAt: 2026-12-13T15:32:29.271Z
---

# x-63baa103 — Report integrated proposal work even when its stamp names an implementation commit

## goal

Make the read-only proposal reconciliation distinguish verified clean slices from integrated work it cannot safely attribute.

## why

At current develop, proposal-reconcile --proposal=x-ef801231 still reports zero issues and zero advisories for shipped-in b753168384c2, although merge 730f366b incorporated it and the slice retains pending metadata. The selected-SDK parent already has other advisories, so the gap is per slice. c-42f43d79 owns the existing read-only report.

## non-goals

- Change any proposal state automatically
- Treat a merge containing unrelated changes as accepted implementation
- Use registry or release receipts as implementation proof

## slices

- global_gate: none

### S1 — Resolve an implementation stamp to its first integration commit
- **Status**: review
- **Files**: `tools/scripts/governance/proposal-reconcile.script.ts`, `tools/scripts/governance/proposal-reconcile.spec.ts`
- **Gate**: type
- **Decisions**: A direct first-parent stamp can stand when the existing scoped change and acceptance checks pass. For a side commit, find the earliest first-parent merge reached from that stamp. Require preserved changed file evidence from the stamped commit as well as accepted implementation attribution in that first integration delta. Report unverified declared stamps as separate issues and keep the report read-only.
- acceptance:
  - "`bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` proves that a source stamp resolves to its exact first integration commit, unrelated or overwritten source changes and ambiguous attribution remain unverified, and the report performs no writes."
  - "`bun run typecheck` and `bun run validate` exit 0."
- shipped-in: `743426fbb16f`

## acceptance

- `bun test tools/scripts/governance/proposal-reconcile.spec.ts --bail` proves that a source stamp resolves to its exact first integration commit, unrelated or overwritten source changes and ambiguous attribution remain unverified, and the report performs no writes.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-13T15:32:34.094Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/x-63baa103-all/attribute-shipped-in-implementation-stamps"}
