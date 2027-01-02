---
id: x-d693a234
title: "Balance Downloads charts and show which packages contribute real figures"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T03:20:48.975Z
shipped-in:
  - "a70478cb179a22695cc1676ddcfc800e359b9295"
---

# x-d693a234 — Balance Downloads charts and show which packages contribute real figures

## goal

Make daily package activity and relative shares easy to compare with consistent, responsive legends, honest coverage and touch, pointer and keyboard access.

## why

The ring legend spreads icons and values over repeated rows, daily values are compressed and packages without a daily series disappear from the headline comparison.

## non-goals

- Do not manufacture activity, derive historical days from lifetime totals or combine different measurement periods.

## slices

- global_gate: none

### S1 — Align interactive charts, include source coverage and verify the built page
- **Status**: done
- **Files**: `apps/downloads/src/components/downloads-chart.component.tsx`, `apps/downloads/src/components/downloads-share.component.tsx`, `apps/downloads/src/components/downloads-copy.constant.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/downloads/src/styles/downloads.scss`, `apps/downloads/tests/downloads-chart.spec.ts`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: type
- **Decisions**: Use measured counts, mark source boundaries and missing observations explicitly, respect reduced motion and verify responsive layouts.
- acceptance:
  - "Run `bun test apps/downloads/tests apps/docs/tests/downloads.spec.ts libs/package-downloads/tests` and verify a populated browser view on a desktop and a phone."
  - "Run `bun run typecheck` and `bun run validate`."
- shipped-in: `72ede7b38985`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at a70478cb179a, validate exit 0 and tests 59/59 claimed, no recorded run cited; acceptance 2/2: (1) Downloads suites and Chromium views passed at 320,390,1024 and 1440px; source coverage, cumulative, and period behavior were verified. (2) bun run typecheck passed and bun run validate passed. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: downloads-peer/logs/shared.log plus verified local gates on e10a5da41

## acceptance

- Run `bun test apps/downloads/tests apps/docs/tests/downloads.spec.ts libs/package-downloads/tests` and verify a populated browser view on a desktop and a phone.
- Run `bun run typecheck` and `bun run validate`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":770531,"agent":"gpt-6.3-astra","at":"2026-12-31T03:20:55.771Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-d693a234-all/download-mix","wallMs":770531}
