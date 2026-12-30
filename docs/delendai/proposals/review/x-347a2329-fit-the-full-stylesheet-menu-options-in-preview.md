---
id: x-347a2329
title: "Fit the full stylesheet menu options in Preview"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T19:04:06.078Z
---

# x-347a2329 — Fit the full stylesheet menu options in Preview

## goal

Keep the stylesheet labels, original-color icons and selection check visible on desktop and compact screens.

## why

The stylesheet menu inherits the narrow trigger width, leaving selected labels less space than the text requires.

## non-goals

- Changing stylesheet support, shared dropdown behavior, or icon artwork.

## slices

- global_gate: none

### S1 — Fit readable stylesheet options in the Preview toolbar
- **Status**: review
- **Files**: `apps/preview/src/client/styles/components/_editor-legacy.scss`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun run typecheck` and `bun run validate`."
  - "Run `bun test apps/preview/tests/design.spec.ts -t 'stylesheet menu fits'` to verify complete selected CSS, SCSS and Sass labels, original images, selection checkmarks and menu containment at desktop and phone widths."
- shipped-in: `ea9161bd89ea`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun run typecheck` and `bun run validate`.
- Run `bun test apps/preview/tests/design.spec.ts -t 'stylesheet menu fits'` to verify complete selected CSS, SCSS and Sass labels, original images, selection checkmarks and menu containment at desktop and phone widths.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":336100,"agent":"gpt-6.2-sol","at":"2026-12-30T19:04:09.401Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-347a2329-all/stylesheet-menu-fit","wallMs":336100}
