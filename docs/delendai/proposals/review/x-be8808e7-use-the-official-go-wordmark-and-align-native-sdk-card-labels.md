---
id: x-be8808e7
title: "Use the official Go wordmark and align native SDK card labels"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.1
createdAt: 2026-12-30T23:43:38.152Z
---

# x-be8808e7 — Use the official Go wordmark and align native SDK card labels

## goal

Show the original Go motion-line wordmark across language tiles and align native SDK descriptions below the card headings.

## why

The current Go tile depicts the mascot and native cards reverse the hierarchy of other language cards.

## non-goals

- Changing registry data or releases

## slices

- global_gate: none

### S1 — Verify original artwork and the native card hierarchy
- **Status**: review
- **Files**: `assets/languages/go.svg`, `assets/languages/SOURCE.md`, `libs/app-shell/tests/language-icons.spec.ts`, `apps/downloads/src/components/downloads-view.component.tsx`, `apps/docs/tests/downloads.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test libs/app-shell/tests/language-icons.spec.ts apps/docs/tests/downloads.spec.ts` and verify the original Go hash and both localized native card headers."
- shipped-in: `de6f589df430`
- review-state: in_review
- review-implementer: gpt-6.2-astra

## acceptance

- Run `bun test libs/app-shell/tests/language-icons.spec.ts apps/docs/tests/downloads.spec.ts` and verify the original Go hash and both localized native card headers.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":610000,"agent":"gpt-6.2-astra","at":"2026-12-30T23:43:46.375Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/x-be8808e7-all/go-native-cards","wallMs":610000}
