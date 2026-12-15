---
id: x-bd7a9dcd
title: "Certify the shared language switch on Benchmarks"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T23:11:40.579Z
---

# x-bd7a9dcd — Certify the shared language switch on Benchmarks

## goal

Certify that both Benchmarks locales expose the shared language selector and reciprocal alternate language metadata.

## why

After r-661b37a3 moved language switching to the common dropdown, the Benchmarks integration test still required the removed navigation anchor's serialized attribute order. The built route has the correct alternate URL in both its head metadata and the common selector. Verify the actual rendered semantics independently of attribute serialization.

## non-goals

- Keep the verified benchmark selection, evidence and public paths unchanged.

## slices

- global_gate: none

### S1 — Verify both localized route destinations by element and attribute
- **Status**: pending
- **Files**: `apps/docs/tests/benchmarks.spec.ts`
- **Gate**: e2e
- **Decisions**: Inspect the rendered alternate link and shared selector option with the existing Bun HTML parser. Preserve all prior evidence and browser checks.
- acceptance:
  - "`bun test --bail apps/docs/tests apps/benchmarks/src/components/studio-view.component.spec.ts` passes for EN and ES public routes."
  - "`bun run typecheck` and `bun run validate` pass."
- shipped-in: `5a44a70f5dcd`

## acceptance

- `bun test --bail apps/docs/tests apps/benchmarks/src/components/studio-view.component.spec.ts` passes for EN and ES public routes.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":459536,"agent":"gpt-6-luna","at":"2026-12-14T23:11:57.464Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-bd7a9dcd-all-G2/certify-shared-benchmarks-language-switch","wallMs":1173536}
