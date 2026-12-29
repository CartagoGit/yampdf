---
id: f-9f4adcf2
title: "Build accessible installer tabs from the certified SDK directory"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:48:01.597Z
---

# f-9f4adcf2 — Build accessible installer tabs from the certified SDK directory

## goal

Read exact package commands, language examples and registry destinations from the existing SDK data.

## why

Consumers need language-specific guidance before the engineering release matrix.

## non-goals

- No synthetic packages or unverified registry claims.

## slices

- global_gate: none

### S1 — Show localized installation guidance and responsive distribution tables
- **Status**: review
- **Files**: `apps/docs/src/components/distribution-page.component.tsx`, `new:apps/docs/src/components/install-guides.component.tsx`, `apps/docs/src/server/build.script.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/distribution.spec.ts`
- **Gate**: type
- **Decisions**: Render static language selectors, shared icon assets and official usage examples from component readmes.
- acceptance:
  - "Run `bun test apps/docs/tests/distribution.spec.ts` and validate the generated site."
- shipped-in: `2efa57986c77`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/distribution.spec.ts` and validate the generated site.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":237250,"agent":"gpt-6.3-astra","at":"2026-12-29T22:48:10.668Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-9f4adcf2-all/sdk-install-guides","wallMs":237250}
