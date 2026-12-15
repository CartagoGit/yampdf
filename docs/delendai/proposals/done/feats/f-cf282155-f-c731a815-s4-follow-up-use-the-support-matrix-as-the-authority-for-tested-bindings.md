---
id: f-cf282155
title: "f-c731a815 S4 follow-up: Use the support matrix as the authority for tested bindings"
kind: feat
status: done
type: proposal
track: distribution
date: 2026-12-12
follows: f-c731a815 S4
shipped-in:
  - "2f2197c8df6e4ce187d2eebdd9341137e65861ce"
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
- **Status**: done
- **Files**: `docs/quality.md`
- **Gate**: docs
- **Decisions**: none
- acceptance:
  - "`bun run validate` confirms all documentation links and support facts preserve the existing declared scope. The quality page labels the three shared fixture runners precisely and points to the canonical matrix, which includes the separately verified Java worker and compiler target. — proven by a spec `delendai work deliver` runs"
- shipped-in: `2f2197c8df6e`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 2f2197c8df6e, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate exited 0 at a checkout where docs/quality.md and validate.script.ts byte-match 2f2197c8df6e and the support matrix is unchanged. Inspected TS/… — Independent Luna review: docs-only change accurately describes the existing TS, Python, PHP, and Java evidence. I ran the required bun run validate check at a checkout whose quality page and validator match the delivery; no native suites were rerun. The 1/1 count is the focused validation check, not a broader test suite.

## acceptance

- `bun run validate` confirms all documentation links and support facts preserve the existing declared scope. The quality page labels the three shared fixture runners precisely and points to the canonical matrix, which includes the separately verified Java worker and compiler target.
