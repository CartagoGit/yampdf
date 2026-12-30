---
id: x-b3c92cd4
title: "Verify formatted template HTML when selecting a shipping label in the browser"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T15:41:34.487Z
---

# x-b3c92cd4 — Verify formatted template HTML when selecting a shipping label in the browser

## goal

Use the actual editor representation in both gallery selection and print geometry tests.

## why

Certification 52781027157 waited for the unformatted source after the studio had already loaded formatted HTML, hiding geometry and download assertions.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Check selected HTML against the shared formatter output
- **Status**: review
- **DependsOn**: [x-67be2b9b, f-fc33d192]
- **Files**: `apps/preview/tests/browser.spec.ts`
- **Gate**: type
- **Decisions**: Keep full text equality, the physical page assertions and the final PDF digest check.
- acceptance:
  - "Run the shipping-label and template gallery search cases in apps/preview/tests/browser.spec.ts."
- shipped-in: `b39b6053c86e`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run the shipping-label and template gallery search cases in apps/preview/tests/browser.spec.ts.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":100456,"agent":"gpt-6.3-astra","at":"2026-12-30T15:41:41.065Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-b3c92cd4-all/editor-proof","wallMs":100456}
