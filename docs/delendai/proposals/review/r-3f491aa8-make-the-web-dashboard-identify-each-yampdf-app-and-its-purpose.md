---
id: r-3f491aa8
title: "Make the web dashboard identify each YamPdf app and its purpose"
kind: refactor
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.47
createdAt: 2026-12-27T13:48:14.087Z
---

# r-3f491aa8 — Make the web dashboard identify each YamPdf app and its purpose

## goal

Give each app a clear entry point while retaining the shared YamPdf brand, theme and language.

## why

The hosted playground is a static SDK example gallery, while the actual PDF studio and local reader run separately. The dashboard currently blurs this distinction and benchmarks and downloads are presented as Docs pages even though they have app-owned components.

## non-goals

- Do not upload local PDFs, replace the shared Preact shell or publish Pages from this unit.

## slices

- global_gate: none

### S1 — Give SDK guides, local Preview, benchmarks and downloads distinct accessible destinations
- **Status**: review
- **Files**: `apps/docs/src/components/home-page.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/src/client/site-controls.ui.ts`, `apps/docs/src/styles/base.scss`, `apps/docs/tests/playground.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/docs/tests/playground.spec.ts` with the approved headless engine and verify the en/es routes distinguish recorded examples from local Preview and preserve locale/theme in app navigation."
  - "Run `bun run docs:build` and inspect the desktop and mobile dashboard links, focus order and active app label with the existing shared theme tokens."
- shipped-in: `10422e83b46b`
- ledger: {"activeMs":488430,"agent":"gpt-6.2-sol","at":"2026-12-27T13:58:26.430Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/r-3f491aa8-S1/dashboard-app-entrypoints","wallMs":488430}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/docs/tests/playground.spec.ts @bbf2176

## acceptance

- Run `bun test apps/docs/tests/playground.spec.ts` with the approved headless engine and verify the en/es routes distinguish recorded examples from local Preview and preserve locale/theme in app navigation.
- Run `bun run docs:build` and inspect the desktop and mobile dashboard links, focus order and active app label with the existing shared theme tokens.
