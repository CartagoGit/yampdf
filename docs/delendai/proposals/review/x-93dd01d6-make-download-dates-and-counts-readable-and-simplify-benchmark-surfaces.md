---
id: x-93dd01d6
title: "Make download dates and counts readable and simplify benchmark surfaces"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T09:36:22.748Z
---

# x-93dd01d6 — Make download dates and counts readable and simplify benchmark surfaces

## goal

Expose axes, measured zeroes and missing dates distinctly and limit excessive scrolling.

## why

The daily bars have no scales and long tables obscure other sections.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Label the observed timeline and simplify the page layout
- **Status**: review
- **DependsOn**: [x-521f3621]
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/benchmarks/src/styles/studio.scss`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Retain source-specific totals and do not estimate gaps.
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` and verify desktop and phone navigation in all apps."
- shipped-in: `79fffeb032cb`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":164000,"agent":"gpt-6.3-astra","at":"2026-12-30T09:36:28.432Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-93dd01d6-all/downloads-axes","wallMs":164000}
