---
id: x-e8eb69f8
title: "Keep mobile app names on one shared baseline and give benchmark controls room"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:51:59.863Z
---

# x-e8eb69f8 — Keep mobile app names on one shared baseline and give benchmark controls room

## goal

Hold the same mobile masthead across every destination and make long benchmark tasks readable at narrow widths.

## why

Heading text changes rows between apps. Tight card padding and clipped tasks obscure the benchmark controls on phones.

## non-goals

- Do not change benchmark selection or measurement semantics.

## slices

- global_gate: none

### S1 — Standardize mobile header structure and benchmark spacing with browser checks
- **Status**: review
- **DependsOn**: [x-2f0ed755, x-742908d8, f-cc5c4878]
- **Files**: `libs/app-shell/_chrome.scss`, `libs/app-shell/_workspace-navigation.scss`, `apps/benchmarks/src/styles/studio.scss`, `apps/benchmarks/src/components/studio-view.component.tsx`, `apps/docs/tests/content-layout.spec.ts`, `apps/docs/tests/benchmarks.spec.ts`, `apps/preview/src/client/styles/_foundation.scss`, `apps/preview/src/client/styles/components/_static-studio.scss`, `apps/downloads/src/styles/downloads.scss`
- **Gate**: type
- **Decisions**: Keep native controls and consistent text baselines. Use shared spacing and verify the actual mobile site across routes.
- acceptance:
  - "Run `bun test apps/docs/tests/content-layout.spec.ts apps/docs/tests/benchmarks.spec.ts apps/docs/tests/site-shell.spec.ts` and verify layout across routes."
  - "Run `bun run validate` successfully."
- shipped-in: `54b7271cc4f4`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/docs/tests/content-layout.spec.ts apps/docs/tests/benchmarks.spec.ts apps/docs/tests/site-shell.spec.ts` and verify layout across routes.
- Run `bun run validate` successfully.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":579000,"agent":"gpt-6.3-astra","at":"2026-12-30T22:52:06.284Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-e8eb69f8-all/mobile-rhythm","wallMs":579000}
