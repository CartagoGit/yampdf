---
id: x-16bf9840
title: "Align the workflow audit with the binding cancellation guard"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.51
createdAt: 2026-12-28T13:30:43.483Z
---

# x-16bf9840 — Align the workflow audit with the binding cancellation guard

## goal

Restore the workflow audit after x-12229d94 changed the binding job cancellation predicate.

## why

At develop 324fb5888, the hosted workflow audit still expects always() for bindings-tier1. The direct audit reproduces one failure. The implementation uses a live-run check, a cumulative binding selector, and the same core dependency outcomes.

## non-goals

- Weakening required checks, changing publication or deploy permissions, or removing fail-closed certification.

## slices

- global_gate: none

### S1 — Verify the new explicit bindings predicate in the workflow audit
- **Status**: review
- **DependsOn**: [x-12229d94]
- **Files**: `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Require the exact cancellation guard and preserve the binding change selector, core success or skip checks, unconditional gate audit, and final certification dependencies.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and see the audit pass."
  - "Run `bun test tools/scripts/ci/certification.spec.ts`, `bun run typecheck`, and `bun run validate`."
- shipped-in: `beb3f54728c0`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and see the audit pass.
- Run `bun test tools/scripts/ci/certification.spec.ts`, `bun run typecheck`, and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":79330,"agent":"gpt-6.2-sol","at":"2026-12-28T13:30:51.245Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-16bf9840-all/cancel-workflow-audit","wallMs":79330}
