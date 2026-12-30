---
id: x-1c02b638
title: "Give each Pages app a distinct destination and a shared navigation rhythm"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T08:17:49.758Z
---

# x-1c02b638 — Give each Pages app a distinct destination and a shared navigation rhythm

## goal

Orient visitors with reusable navigation icons, an active bookmark and task-specific guidance.

## why

Long repeated titles wrap the header, SDK tasks are hidden behind technical headings and actions have inconsistent feedback.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Share app navigation, interactive states and purpose-led landing text
- **Status**: review
- **DependsOn**: [x-9122978c]
- **Files**: `libs/app-shell/_chrome.scss`, `libs/app-shell/app-header.component.tsx`, `apps/docs/src/styles/base.scss`, `apps/docs/src/styles/_dashboard.scss`, `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/components/site-layout.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: type
- **Decisions**: Keep native links, keyboard focus, translated labels and reduced motion.
- acceptance:
  - "Run `bun test apps/docs/tests/site-build.spec.ts` and verify desktop and phone navigation in all apps."
- shipped-in: `f787ad4eca27`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/site-build.spec.ts` and verify desktop and phone navigation in all apps.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":797507,"agent":"gpt-6.3-astra","at":"2026-12-30T08:17:58.740Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-1c02b638-all/orient-site-navigation","wallMs":797507}
