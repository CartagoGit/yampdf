---
id: x-8cd6ab31
title: "Measure PDF fidelity at the reference zoom after initial page fitting"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:34:26.936Z
---

# x-8cd6ab31 — Measure PDF fidelity at the reference zoom after initial page fitting

## goal

Ensure every source and optimized PDF comparison samples the same reference scale including after the viewer fits the first page.

## why

The CI report comparison expects 960 by 320 pixels but now reads the correct first-fit canvas at 813 by 271 pixels. Sample the full size raster explicitly.

## non-goals

- Keep the image fidelity, expected canvas size and byte budgets unchanged. Do not alter the viewer's initial fit.

## slices

- global_gate: none

### S1 — Select reference zoom and wait for the full raster before sampling
- **Status**: review
- **DependsOn**: [x-e9d175e5, x-6056c370, x-f062e347]
- **Files**: `apps/preview/tests/performance.spec.ts`
- **Gate**: type
- **Decisions**: Use the same viewer zoom control available to a consumer and verify the committed zoom and displayed raster before sampling.
- acceptance:
  - "Run `bun test apps/preview/tests/performance.spec.ts -t 'report template policy'` and recheck identical image evidence."
  - "Run `bun run validate` and `bun run typecheck`."
- shipped-in: `06685f1ca3bc`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/performance.spec.ts -t 'report template policy'` and recheck identical image evidence.
- Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":142737,"agent":"gpt-6.3-astra","at":"2026-12-30T21:34:31.895Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-8cd6ab31-all/viewer-fidelity","wallMs":142737}
