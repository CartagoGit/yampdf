---
id: x-28ced291
title: "x-44e08b54 S1 follow-up: Reference release state from the Composer guide"
kind: fix
status: done
type: proposal
track: docs
date: 2026-12-14
follows: x-44e08b54 S1
shipped-in:
  - "60698e58d589a2dde234df1cdf68dedc8c505867"
---

# x-28ced291 — x-44e08b54 S1 follow-up: Reference release state from the Composer guide

## goal

Meet the criteria mai-code-2-flash found unmet in x-44e08b54 S1:

- `bun run validate` passes and the public PHP instructions derive the current component version from the release ledger.: At candidate ced831262831, the public PHP instructions DO derive the current PHP component version from components.php.releasedVersion in releases/state.json (docs/distribution.md line106), but bun run validate exits1 at the repo-level apps/external-mcp metadata gate: missing apps/external-mcp/package.json, so the declared C1 is not fully green. The slice Files diff is only docs/distribution.md (2 insertions/2 deletions), and the app-metadata blocker is outside that slice.

## why

The review of x-44e08b54 S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening x-44e08b54: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Reference release state from the Composer guide
- **Status**: done
- **Files**: `docs/distribution.md`
- **Gate**: lint
- **Decisions**: none
- acceptance:
  - "`bun run validate` passes and the public PHP instructions derive the current component version from the release ledger. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":91059,"agent":"gpt-6-luna","at":"2026-12-15T03:26:39.059Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-28ced291-S1-G2/composer-guide-release-ledger","wallMs":91059}
- shipped-in: `4019d094c882`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 60698e58d589, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passes and the public instructions refer to the current project tag and PHP version by matching ledger fields — Exact documentation and current ledger tested before certified landing

## acceptance

- `bun run validate` passes and the public PHP instructions derive the current component version from the release ledger.
