---
id: f-fee1cba4
title: "f-e129f55e S4 follow-up: Verify every SDK descriptor in the hosted capability catalog gate"
kind: feat
status: review
type: proposal
track: bindings
date: 2026-12-11
follows: f-e129f55e S4
---

# f-fee1cba4 — f-e129f55e S4 follow-up: Verify every SDK descriptor in the hosted capability catalog gate

## goal

Deliver f-e129f55e S4, which was added while f-e129f55e was in review:

- The capability spec compares the complete catalog to package-owned descriptors, checks Java mergeBytes and excludes Java from projection runtimes.: S4 was added while f-e129f55e was in review
- The hosted PR workflow runs the capability compiler tests in its existing required gate.: S4 was added while f-e129f55e was in review

## why

A proposal in review never returns to work: f-e129f55e S4 is delegated here (follow-up), so the rest of f-e129f55e is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-e129f55e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Verify every SDK descriptor in the hosted capability catalog gate
- **Status**: pending
- **Files**: `.github/workflows/pr.yml`, `tools/scripts/capabilities/capabilities.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "The capability spec compares the complete catalog to package-owned descriptors, checks Java mergeBytes and excludes Java from projection runtimes. — proven by tools/scripts/capabilities/capabilities.spec.ts"
  - "The hosted PR workflow runs the capability compiler tests in its existing required gate. — proven by tools/scripts/capabilities/capabilities.spec.ts"
- criterion-evidence: 1 fail tools/scripts/capabilities/capabilities.spec.ts @c23026e
- criterion-evidence: 2 fail tools/scripts/capabilities/capabilities.spec.ts @c23026e
- ledger: {"activeMs":40649,"agent":"gpt-6.2-sol","at":"2026-12-11T13:41:27.649Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-fee1cba4-S1/verify-sdk-descriptors-in-ci","wallMs":40649}
- shipped-in: `4ba4c10eb8ce`

## acceptance

- The capability spec compares the complete catalog to package-owned descriptors, checks Java mergeBytes and excludes Java from projection runtimes.
- The hosted PR workflow runs the capability compiler tests in its existing required gate.
