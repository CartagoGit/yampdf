---
id: r-e0edeff8
title: "r-949e1940 S2 follow-up: Recognize generated dependency residue after app moves"
kind: refactor
status: in-progress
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
- **Status**: pending
- **Files**: `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun run validate` passes with a synthetic old app directory holding only node_modules and rejects the same directory when application source exists without a manifest. — proven by a spec `delendai work deliver` runs"

## acceptance

- `bun run validate` passes with a synthetic old app directory holding only node_modules and rejects the same directory when application source exists without a manifest.
