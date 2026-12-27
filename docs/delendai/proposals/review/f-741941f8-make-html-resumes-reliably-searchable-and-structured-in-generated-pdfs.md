---
id: f-741941f8
title: "Make HTML resumes reliably searchable and structured in generated PDFs"
kind: feat
status: review
type: proposal
track: preview
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T21:34:12.003Z
---

# f-741941f8 — Make HTML resumes reliably searchable and structured in generated PDFs

## goal

Guarantee selectable text and stable Unicode reading order for supported HTML resume output, and offer an editable one-column resume in Preview.

## why

The exact 0.45.0 candidate emitted selectable text and semantic tags for single render. Text remained extractable in repeat and merge samples, but those outputs lost document-level structure. Resume and applicant tracking workflows benefit from real text, ordinary headings and logical order.

## non-goals

- No claim of compatibility with every applicant tracking system, ranking outcome or certified PDF/UA.
- No OCR for flattened scans, private document uploads, resume keyword stuffing or automated screening.
- Do not change existing signature and large merge semantics; qualify semantic preservation across page operations separately before promising it.

## slices

- global_gate: none

### S1 — Make tagged single-document rendering explicit and test resume reading order
- **Status**: review
- **Files**: `product/yampdf/core/src/render/render_service.rs`, `product/yampdf/core/tests/cli_spec.rs`, `product/yampdf/core/README.md`
- **Gate**: none
- **Decisions**: Use the supported Chromium print option to request PDF tagging from the pinned renderer. Test real PDF text and structure in the native CLI. Verify regular text order independently from tagged data and document the limitation for image-only text and page manipulation.
- acceptance:
  - "Run `cargo test --release --test cli_spec render_and_opted_in_file_repeat_with_verified_browser_when_configured` with the verified browser and assert tagged headings and ordered resume text including Unicode."
  - "Run `bun run validate` and independently inspect the generated sample with Poppler and qpdf."
- shipped-in: `b27a42cb8ac1`
- review-state: in_review
- review-implementer: gpt-6.2-sol

### S2 — Add a single-column resume template to the bilingual Preview gallery
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `new:apps/preview/templates/resume.template.json`, `apps/preview/templates/data-variants.registry.json`, `apps/preview/src/client/template-gallery.registry.ts`, `apps/preview/tests/template-operation.spec.ts`, `apps/preview/tests/editor.spec.ts`, `apps/preview/tests/preview.spec.ts`, `apps/preview/tests/repeat.spec.ts`, `apps/preview/tests/performance.spec.ts`, `apps/preview/tests/browser.spec.ts`, `apps/preview/tests/design.spec.ts`, `apps/preview/tests/sdk-media.spec.ts`
- **Gate**: none
- **Decisions**: Use synthetic resume details, conventional visible section headings, visible contact text, dates, normal bullets and no images for text. Give English and Spanish names and compatible distinct registry variants through the existing template model. Keep the HTML self-contained and use the standard Preview export and copy flow. After a validated YamPdf production release, track the owner CV application rebuild separately. Preserve its bilingual source model and distinguish the owner-reviewed showcase from the reusable synthetic template.
- acceptance:
  - "Run `bun test apps/preview/tests/template-operation.spec.ts` and validate gallery registration and variant compatibility."
  - "Scenario: With either supported locale the resume is discoverable in Preview, renders through the ordinary selected SDK path, downloads as a one-column text PDF, and independent extraction sees the name, contact, experience, education and skills in order."
- shipped-in: `75ad3e039b0d`
- ledger: {"activeMs":930323,"agent":"gpt-6.2-sol","at":"2026-12-27T22:18:10.323Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-741941f8-S2-G2/bilingual-resume-gallery","wallMs":1694323}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/preview/tests/template-operation.spec.ts @f032a55

### S3 — Qualify preservation of logical structure in bounded repeat and merge
- **Status**: review
- **DependsOn**: [S1]
- **Files**: `new:docs/delendai/evidence/tagged-pdf-multipage.md`, `new:tools/scripts/benchmark/tagged-pdf-probe.script.ts`
- **Gate**: none
- **Decisions**: Best starting point is an opt-in capped projector over already parsed lopdf objects and the existing per-copy visual object mapping. Rebuild ordered K and parent relationships, page MCIDs and fresh StructParents keys, tagged annotation OBJR and StructParent mappings, ParentTree and ParentTreeNextKey. For supported tables namespace per-copy IDs and Headers and rebuild IDTree. Preserve original marked-content stream bytes and explicit document language and role semantics. Refuse unsupported graphs, stale annotation targets and unknown references before publishing output. Keep the existing 150k streaming route unchanged and measure the bounded work and output size separately.
- acceptance:
  - "Run `bun tools/scripts/benchmark/tagged-pdf-probe.script.ts` to compare current text, structure, pages, links and resource use with an independently checked candidate or record an explicit unsupported outcome."
- shipped-in: `665fdbc2ef49`
- ledger: {"activeMs":699698,"agent":"gpt-6.2-sol","at":"2026-12-27T22:40:05.698Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-741941f8-S3/tagged-pdf-multipage","wallMs":699698}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `cargo test --release --test cli_spec render_and_opted_in_file_repeat_with_verified_browser_when_configured` with the verified browser and assert tagged headings and ordered resume text including Unicode.
- Run `bun run validate` and independently inspect the generated sample with Poppler and qpdf.
- Run `bun test apps/preview/tests/template-operation.spec.ts` and validate gallery registration and variant compatibility.
- Scenario: With either supported locale the resume is discoverable in Preview, renders through the ordinary selected SDK path, downloads as a one-column text PDF, and independent extraction sees the name, contact, experience, education and skills in order.
- Run `bun tools/scripts/benchmark/tagged-pdf-probe.script.ts` to compare current text, structure, pages, links and resource use with an independently checked candidate or record an explicit unsupported outcome.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T21:34:21.118Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/f-741941f8-all-G5/searchable-tagged-pdf"}
