---
id: c-d0212a84
title: "c-ec56340b S1 follow-up: Reconcile the promoted revision and record the Git release"
kind: chore
status: retired
type: proposal
track: release
date: 2026-12-14
follows: c-ec56340b S1
---

# c-d0212a84 — c-ec56340b S1 follow-up: Reconcile the promoted revision and record the Git release

## goal

Meet the criteria deepseek-v4.1-flash found unmet in c-ec56340b S1:

- `bun tools/scripts/release/engine/record.script.ts --revision=5a44e0e3f5a70260ef8788407e2f3581109d8a4d --tag=v0.21.0` is idempotent and preserves the published registry map.: Ran once at this delivery; exit 1. The script's ancestry guard at tools/scripts/release/engine/record.script.ts:60 ran git merge-base --is-ancestor 5c6526ad932e0bb0ad0beba79cd000773b83c244 5a44e0e3f5a70260ef8788407e2f3581109d8a4d and it returned 1. releases/state.json lastRelease is now v0.21.1 at 5c6526ad, so recording v0.21.0 is a downgrade and is correctly refused; the acceptance cannot pass against the current ledger and must be revalidated. Ledger bytes were unchanged by the attempt.

## why

The review of c-ec56340b S1 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening c-ec56340b: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Reconcile the promoted revision and record the Git release
- **Status**: pending
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "`bun tools/scripts/release/engine/record.script.ts --revision=5a44e0e3f5a70260ef8788407e2f3581109d8a4d --tag=v0.21.0` is idempotent and preserves the published registry map. — proven by a spec `delendai work deliver` runs"

## acceptance

- `bun tools/scripts/release/engine/record.script.ts --revision=5a44e0e3f5a70260ef8788407e2f3581109d8a4d --tag=v0.21.0` is idempotent and preserves the published registry map.
