---
id: x-85ab747b
title: "Run zoom and delayed template browser interactions once per viewer scenario"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T21:30:42.600Z
---

# x-85ab747b — Run zoom and delayed template browser interactions once per viewer scenario

## goal

Prove that a single native viewer selection completes while PDF verification overlaps zoom or a later selection. Remove retries that can mask a dropped first interaction.

## why

Local Chromium took 36 seconds for the zoom case. Stateful browser expressions use a polling helper that can replay the entire interaction after failure.

## non-goals

- Do not weaken the semantic PDF checks, change worker output or increase the test deadlines.

## slices

- global_gate: none

### S1 — Time and exercise exactly one final verification and one superseded template interaction
- **Status**: review
- **DependsOn**: [x-e9d175e5, x-1e9f005d, x-b3c92cd4]
- **Files**: `apps/preview/tests/browser.spec.ts`, `apps/preview/src/application/preview-command.service.ts`, `apps/preview/tests/preview-command-timing.spec.ts`
- **Gate**: type
- **Decisions**: Use the existing single-run browser harness, keep readiness probes read-only, assert correct selection, zoom, canvas and publication metadata.
- acceptance:
  - "Run `bun test apps/preview/tests/browser.spec.ts -t 'zoom during final verification|older template completion'` in the real renderer and check each interaction runs only once."
  - "Run `bun run validate` and `bun run typecheck`."
- shipped-in: `bd08aa102716`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/browser.spec.ts -t 'zoom during final verification|older template completion'` in the real renderer and check each interaction runs only once.
- Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":500334,"agent":"gpt-6.3-astra","at":"2026-12-30T21:30:49.111Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-85ab747b-all/viewer-once","wallMs":2100334}
