---
id: c-6aeb2407
title: "Reconcile the retired browser smoke lineage with its tested replacement"
kind: chore
status: done
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:09:16.347Z
shipped-in:
  - "f15b71ae721d86920f802a28f1fe4c1d2fcbc528"
---

# c-6aeb2407 — Reconcile the retired browser smoke lineage with its tested replacement

## goal

Retain both equivalent fix histories under develop and record proof before dropping obsolete WIP refs.

## why

A resumed implementation and a retired unit have identical code but disjoint commits; the guard correctly protects the original history.

## non-goals

- No runtime change, no gate bypass and no duplicate proposal status.

## slices

- global_gate: none

### S1 — Reconcile both histories with the tested review state
- **Status**: done
- **Files**: `new:docs/delendai/evidence/browser-wasm-reconciliation.md`
- **Gate**: type
- **Decisions**: Check exact code equality and retain the review ledger before a no-content merge. Record the pinned browser smoke.
- acceptance:
  - "Run `bun run validate` and `bun run typecheck` after preserving both histories."
- shipped-in: `5ecda4499f1d`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6.3-astra
- review-log: approved by gpt-6.3-astra — verified at f15b71ae721d, validate exit 0 and tests 54/54 claimed, no recorded run cited; acceptance 1/1: (1) Verified identical trees of 59d7c894d and ff80febde. Merge ace50e5e6 contains 5f8515385 as second parent and its tree equals the first parent. Both histories a… — Independent check of merged history and empirical results. See release-0.77.0/g16-criteria.log. 54 tests and 834 assertions across 4 suites plus successful validate and typecheck on 186943c05.

## acceptance

- Run `bun run validate` and `bun run typecheck` after preserving both histories.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":911355,"agent":"gpt-6.2-sol","at":"2026-12-30T00:09:24.639Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-6aeb2407-all/restore-wasm-lineage","wallMs":911355}
