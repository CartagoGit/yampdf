---
id: x-651c5045
title: "Preserve localized resume metadata and contact links in Preview exports"
kind: fix
status: review
type: proposal
track: preview
date: 2026-12-29
delendai-version: 0.4.53
createdAt: 2026-12-29T14:50:31.306Z
---

# x-651c5045 — Preserve localized resume metadata and contact links in Preview exports

## goal

Export the canonical bilingual resume with the right PDF document language and title, ordered text, and a usable email contact.

## why

The current Spanish resume produces ordered UTF-8 text and tagged headings, but qpdf shows Catalog /Lang en-US because only its inner main element declares es. The contact is plain text.

## non-goals

- No changes to PDF operations, viewer language, external network behavior or claims of universal ATS or PDF/UA compatibility.

## slices

- global_gate: none

### S1 — Carry the canonical resume language into the PDF catalog
- **Status**: review
- **Files**: `apps/preview/templates/resume.template.json`, `apps/preview/templates/data-variants.registry.json`, `apps/preview/tests/template-operation.spec.ts`
- **Gate**: type
- **Decisions**: Make the canonical template a complete document with a title. Keep compatibility for saved fragment forms. Preserve literal visible contact text and only make ordinary email addresses clickable. Reuse the current safe projection and keep all other templates on their existing path.
- acceptance:
  - "Run `bun test apps/preview/tests/template-operation.spec.ts` with both built-in languages, legacy fragments and editable names and contacts. Check that unusual contacts remain text."
  - "Render both exact gallery variants using `yampdf render` and independently confirm /Lang, title, ordered Unicode text and contact action with qpdf and Poppler. Run `bun run validate` and `bun run typecheck`."
- shipped-in: `5dce5b6f5b39`
- review-state: in_review
- review-implementer: gpt-6.3-astra
- criterion-evidence: 1 pass apps/preview/tests/template-operation.spec.ts @8e12d46

## acceptance

- Run `bun test apps/preview/tests/template-operation.spec.ts` with both built-in languages, legacy fragments and editable names and contacts. Check that unusual contacts remain text.
- Render both exact gallery variants using `yampdf render` and independently confirm /Lang, title, ordered Unicode text and contact action with qpdf and Poppler. Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-29T14:50:39.002Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-651c5045-all/resume-document-language"}
