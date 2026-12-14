---
id: r-e0edeff8
title: "r-949e1940 S2 follow-up: Recognize generated dependency residue after app moves"
kind: refactor
status: review
type: proposal
track: architecture
date: 2026-12-14
follows: r-949e1940 S2
---

# r-e0edeff8 — r-949e1940 S2 follow-up: Recognize generated dependency residue after app moves

## goal

Deliver r-949e1940 S2, which was added while r-949e1940 was in review:

- `bun run validate` passes with a synthetic old app directory holding only node_modules and rejects the same directory when application source exists without a manifest.: S2 was added while r-949e1940 was in review

## why

A proposal in review never returns to work: r-949e1940 S2 is delegated here (follow-up), so the rest of r-949e1940 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening r-949e1940: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Recognize generated dependency residue after app moves
- **Status**: review
- **Files**: `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun run validate` passes with a synthetic old app directory holding only node_modules and rejects the same directory when application source exists without a manifest. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":134759,"agent":"gpt-6-luna","at":"2026-12-14T20:56:17.759Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/r-e0edeff8-S1/validate-generated-app-residue","wallMs":134759}
- shipped-in: `a05239affd9e`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `bun run validate` passes with a synthetic old app directory holding only node_modules and rejects the same directory when application source exists without a manifest.
