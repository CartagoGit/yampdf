---
id: f-cf282155
title: "f-c731a815 S4 follow-up: Use the support matrix as the authority for tested bindings"
kind: feat
status: review
type: proposal
track: distribution
date: 2026-12-12
follows: f-c731a815 S4
---

# f-cf282155 — f-c731a815 S4 follow-up: Use the support matrix as the authority for tested bindings

## goal

Deliver f-c731a815 S4, which was added while f-c731a815 was in review:

- `bun run validate` confirms all documentation links and support facts preserve the existing declared scope. The quality page labels the three shared fixture runners precisely and points to the canonical matrix, which includes the separately verified Java worker and compiler target.: S4 was added while f-c731a815 was in review

## why

A proposal in review never returns to work: f-c731a815 S4 is delegated here (follow-up), so the rest of f-c731a815 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-c731a815: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Use the support matrix as the authority for tested bindings
- **Status**: review
- **Files**: `docs/quality.md`
- **Gate**: docs
- **Decisions**: none
- acceptance:
  - "`bun run validate` confirms all documentation links and support facts preserve the existing declared scope. The quality page labels the three shared fixture runners precisely and points to the canonical matrix, which includes the separately verified Java worker and compiler target. — proven by a spec `delendai work deliver` runs"
- shipped-in: `2f2197c8df6e`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- `bun run validate` confirms all documentation links and support facts preserve the existing declared scope. The quality page labels the three shared fixture runners precisely and points to the canonical matrix, which includes the separately verified Java worker and compiler target.
