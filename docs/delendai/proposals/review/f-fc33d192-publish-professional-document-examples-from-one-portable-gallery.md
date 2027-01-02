---
id: f-fc33d192
title: "Publish professional document examples from one portable gallery"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T14:13:13.514Z
---

# f-fc33d192 — Publish professional document examples from one portable gallery

## goal

Offer business, logistics, editorial and personal templates with credible content and purpose-made photography on CLI and web.

## why

Illustrated placeholders and generic preset overlays made examples impractical.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Build and print the shared gallery
- **Status**: review
- **DependsOn**: [x-8aaf05a2]
- **Files**: `apps/preview/public/template-assets/README.md`, `apps/preview/public/template-assets/provenance.json`, `apps/preview/tests/sdk-media.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `apps/preview/tests/template-operation.spec.ts`, `apps/preview/templates/badge.template.json`, `apps/preview/templates/case-study.template.json`, `apps/preview/templates/catalog.template.json`, `apps/preview/templates/certificate.template.json`, `apps/preview/templates/data-variants.registry.json`, `apps/preview/templates/event-ticket.template.json`, `apps/preview/templates/invoice.template.json`, `apps/preview/templates/label.template.json`, `apps/preview/templates/labels.template.json`, `apps/preview/templates/lookbook.template.json`, `apps/preview/templates/magazine.template.json`, `apps/preview/templates/menu.template.json`, `apps/preview/templates/mixed.template.json`, `apps/preview/templates/portfolio.template.json`, `apps/preview/templates/proposal.template.json`, `apps/preview/templates/recipe.template.json`, `apps/preview/templates/report.template.json`, `apps/preview/templates/resume.template.json`, `apps/preview/templates/shipping-label.template.json`, `apps/preview/templates/unicode.template.json`, `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/src/browser/browser-preview.ui.ts`, `new:apps/preview/templates/delivery-note.template.json`, `new:apps/preview/templates/service-agreement.template.json`, `new:apps/preview/templates/photo-resume.template.json`, `new:apps/preview/templates/presentation.template.json`
- **Gate**: type
- **Decisions**: Derive counts from the canonical registry and keep sample data synthetic. Preserve existing IDs.
- acceptance:
  - "Run `bun test apps/preview/tests/sdk-media.spec.ts` and check print layouts and bytes."
- shipped-in: `a5909b169c79`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/sdk-media.spec.ts` and check print layouts and bytes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":152660,"agent":"gpt-6.3-astra","at":"2026-12-30T14:13:21.485Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/f-fc33d192-all/professional-examples","wallMs":1101175}
