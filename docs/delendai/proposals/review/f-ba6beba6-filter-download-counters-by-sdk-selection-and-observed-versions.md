---
id: f-ba6beba6
title: "Filter download counters by SDK selection and observed versions"
kind: feat
status: review
type: proposal
track: general
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T22:44:28.258Z
---

# f-ba6beba6 — Filter download counters by SDK selection and observed versions

## goal

Show comparable totals and narrow the shared downloads report to multiple languages.

## why

A single registry selector hides which SDK and release contributed to measured activity.

## non-goals

- Never add incomparable registry windows, assets or nested version counters.

## slices

- global_gate: none

### S1 — Select multiple languages and relevant versions
- **Status**: review
- **Files**: `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/styles/downloads.scss`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Use existing report selectors and accessible multi-select controls with localized metric labels.
- acceptance:
  - "Run `bun test apps/docs/tests/downloads.spec.ts` with language selection and scoped version counters."
- shipped-in: `b5f5c0270c0e`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/downloads.spec.ts` with language selection and scoped version counters.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":213512,"agent":"gpt-6.3-astra","at":"2026-12-29T22:44:38.665Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-ba6beba6-all/download-filters","wallMs":213512}
