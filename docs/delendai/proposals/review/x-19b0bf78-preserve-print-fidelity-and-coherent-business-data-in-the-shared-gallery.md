---
id: x-19b0bf78
title: "Preserve print fidelity and coherent business data in the shared gallery"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T14:36:31.956Z
---

# x-19b0bf78 — Preserve print fidelity and coherent business data in the shared gallery

## goal

Align Studio and CLI printing and demonstrate editable shipment, invoice and delivery details with consistent references.

## why

Browser print defaults suppress backgrounds, trailing elements can recolor slides, and real orders need more than one variable field.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Match print output and exercise editable business fields
- **Status**: review
- **DependsOn**: [f-fc33d192]
- **Files**: `apps/preview/src/browser/browser-preview.model.ts`, `apps/preview/tests/browser-preview.spec.ts`, `apps/preview/templates/presentation.template.json`, `apps/preview/templates/invoice.template.json`, `apps/preview/templates/shipping-label.template.json`, `apps/preview/templates/delivery-note.template.json`, `apps/preview/templates/data-variants.registry.json`, `apps/preview/tests/sdk-media.spec.ts`
- **Gate**: type
- **Decisions**: Derive counts from the canonical registry and keep sample data synthetic. Preserve existing IDs.
- acceptance:
  - "Run bun test apps/preview/tests/browser-preview.spec.ts apps/preview/tests/sdk-media.spec.ts and compare all gallery page sizes and printed backgrounds."
- shipped-in: `4b8339737596`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run bun test apps/preview/tests/browser-preview.spec.ts apps/preview/tests/sdk-media.spec.ts and compare all gallery page sizes and printed backgrounds.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":360004,"agent":"gpt-6.3-astra","at":"2026-12-30T14:36:38.709Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-19b0bf78-all/studio-print","wallMs":2890295}
