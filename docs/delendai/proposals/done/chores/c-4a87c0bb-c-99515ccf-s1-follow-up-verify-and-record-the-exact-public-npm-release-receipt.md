---
id: c-4a87c0bb
title: "c-99515ccf S1 follow-up: Verify and record the exact public npm release receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
follows: c-99515ccf S1
shipped-in:
  - "b2f119396b3150c05acc18220d9172a036f601ff"
---

# c-4a87c0bb — c-99515ccf S1 follow-up: Verify and record the exact public npm release receipt

## goal

Meet the criteria mai-code-2-flash found unmet in c-99515ccf S1:

- `bun run validate` and `bun run typecheck` pass. Certified develop delivery records the previously verified npm release.: At candidate bb05765fe158, bun run typecheck passes, but bun run validate exits1 because apps/external-mcp is missing package.json (`every app must declare @yampdf/<name>`). This candidate diff is only releases/state.json (71-line changed file,49 insertions/22 deletions), and the missing app package is repo-level drift outside its slice Files, but it is explicitly part of the declared C3 and blocks certified delivery. C1 and C2 are green: the exact record-npm command passed twice with identical state.json MD5 (9d5dfe6d815b7a9ecd6a4901eea60df6), and the two spec files passed21/21 with146 expect.

## why

The review of c-99515ccf S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-99515ccf: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify and record the exact public npm release receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun run validate` and `bun run typecheck` pass. Certified develop delivery records the previously verified npm release. — proven by a spec `delendai work deliver` runs"
- shipped-in: `b2f119396b31`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b2f119396b31, validate exit 0 and tests 21/21 claimed, no recorded run cited; acceptance 1/1: (1) Independent review: first-parent merge b2f119396b3150c05acc18220d9172a036f601ff is an ancestor of origin/develop and changes releases/state.json to retain yamp… — Approved independently. Verified source merge b2f119396b3150c05acc18220d9172a036f601ff and metadata revalidation merge 17c41f322ea45241ae3c5f3aab6718b1c4c649bd on develop, exact first-parent release-state diff, immutable 0.11.8 receipt, later 0.11.10 tag, and both current gates.

## acceptance

- `bun run validate` and `bun run typecheck` pass. Certified develop delivery records the previously verified npm release.
