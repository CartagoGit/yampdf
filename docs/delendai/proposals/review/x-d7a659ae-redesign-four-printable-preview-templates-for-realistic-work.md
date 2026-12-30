---
id: x-d7a659ae
title: "Redesign four printable Preview templates for realistic work"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T09:50:50.549Z
---

# x-d7a659ae — Redesign four printable Preview templates for realistic work

## goal

Make a readable one-column resume, a clear invoice, a concert ticket and a botanical certificate distinct at print size.

## why

The original examples repeat a generic layout and enlarge small photos to full sheets.

## non-goals

- Do not change evidence, measurement methodology or package versions.

## slices

- global_gate: none

### S1 — Improve typography, hierarchy, print styles and image scale in the shared archives
- **Status**: review
- **DependsOn**: [x-758e8ad8]
- **Files**: `apps/preview/templates/resume.template.json`, `apps/preview/templates/invoice.template.json`, `apps/preview/templates/event-ticket.template.json`, `apps/preview/templates/certificate.template.json`
- **Gate**: type
- **Decisions**: Keep data projection fields, asset identities and selectable text. Render and inspect the resulting pages.
- acceptance:
  - "Run `bun test apps/preview/tests/template-operation.spec.ts` and verify four one-page print outputs."
- shipped-in: `316f7ee62969`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test apps/preview/tests/template-operation.spec.ts` and verify four one-page print outputs.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":136594,"agent":"gpt-6.3-astra","at":"2026-12-30T09:50:57.972Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-d7a659ae-all/preview-samples","wallMs":1942594}
