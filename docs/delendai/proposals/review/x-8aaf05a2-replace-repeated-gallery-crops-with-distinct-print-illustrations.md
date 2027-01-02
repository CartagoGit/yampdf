---
id: x-8aaf05a2
title: "Replace repeated gallery crops with distinct print illustrations"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T14:06:14.281Z
---

# x-8aaf05a2 — Replace repeated gallery crops with distinct print illustrations

## goal

Ship portable high-resolution custom artwork shared by both Preview clients.

## why

Repeated low-resolution crops were unrelated to their sample documents.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Illustrate each document
- **Status**: review
- **Files**: `apps/preview/public/template-assets/README.md`, `apps/preview/public/template-assets/provenance.json`, `apps/preview/tests/sdk-media.spec.ts`, `apps/preview/templates/badge.template.json`, `apps/preview/templates/case-study.template.json`, `apps/preview/templates/catalog.template.json`, `apps/preview/templates/certificate.template.json`, `apps/preview/templates/event-ticket.template.json`, `apps/preview/templates/invoice.template.json`, `apps/preview/templates/label.template.json`, `apps/preview/templates/labels.template.json`, `apps/preview/templates/lookbook.template.json`, `apps/preview/templates/magazine.template.json`, `apps/preview/templates/menu.template.json`, `apps/preview/templates/mixed.template.json`, `apps/preview/templates/portfolio.template.json`, `apps/preview/templates/proposal.template.json`, `apps/preview/templates/recipe.template.json`, `apps/preview/templates/report.template.json`, `apps/preview/templates/shipping-label.template.json`, `apps/preview/templates/unicode.template.json`
- **Gate**: type
- **Decisions**: Keep the portable v3 format and bounded WebP size.
- acceptance:
  - "Run `bun test apps/preview/tests/sdk-media.spec.ts` and check gallery dimensions and bytes."
- shipped-in: `dc81628ebfde`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/sdk-media.spec.ts` and check gallery dimensions and bytes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":264333,"agent":"gpt-6.3-astra","at":"2026-12-30T14:06:22.303Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-8aaf05a2-all/preview-art","wallMs":264333}
