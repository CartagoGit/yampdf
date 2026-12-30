---
id: c-6aeb2407
title: "Reconcile the retired browser smoke lineage with its tested replacement"
kind: chore
status: review
type: proposal
track: quality
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T00:09:16.347Z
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
- **Status**: review
- **Files**: `new:docs/delendai/evidence/browser-wasm-reconciliation.md`
- **Gate**: type
- **Decisions**: Check exact code equality and retain the review ledger before a no-content merge. Record the pinned browser smoke.
- acceptance:
  - "Run `bun run validate` and `bun run typecheck` after preserving both histories."
- shipped-in: `5ecda4499f1d`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run validate` and `bun run typecheck` after preserving both histories.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":911355,"agent":"gpt-6.2-sol","at":"2026-12-30T00:09:24.639Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-6aeb2407-all/restore-wasm-lineage","wallMs":911355}
