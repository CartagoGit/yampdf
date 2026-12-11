---
id: x-1e673817
title: "x-a247e669 S4 follow-up: Preserve explicit version-one template archive compatibility"
kind: fix
status: review
type: proposal
track: metadata
date: 2026-12-11
follows: x-a247e669 S4
---

# x-1e673817 — x-a247e669 S4 follow-up: Preserve explicit version-one template archive compatibility

## goal

Deliver x-a247e669 S4, which was added while x-a247e669 was in review:

- The editor archive tests reject invalid headers and accept explicit v1, and `bun test apps/preview/tests/design.spec.ts --test-name-pattern "template/data studio" --timeout 60000` imports and deletes a real legacy archive at all three supported viewports.: S4 was added while x-a247e669 was in review

## why

A proposal in review never returns to work: x-a247e669 S4 is delegated here (follow-up), so the rest of x-a247e669 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening x-a247e669: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Preserve explicit version-one template archive compatibility
- **Status**: pending
- **Files**: `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "The editor archive tests reject invalid headers and accept explicit v1, and `bun test apps/preview/tests/design.spec.ts --test-name-pattern "template/data studio" --timeout 60000` imports and deletes a real legacy archive at all three supported viewports. — proven by apps/preview/tests/editor.spec.ts, apps/preview/tests/design.spec.ts"
- criterion-evidence: 1 fail apps/preview/tests/design.spec.ts @2c42344
- ledger: {"activeMs":43427,"agent":"gpt-6.2-sol","at":"2026-12-11T15:21:04.427Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-1e673817-S1/restore-legacy-template-v1","wallMs":43427}
- shipped-in: `1d55a15ced64`

## acceptance

- The editor archive tests reject invalid headers and accept explicit v1, and `bun test apps/preview/tests/design.spec.ts --test-name-pattern "template/data studio" --timeout 60000` imports and deletes a real legacy archive at all three supported viewports.
