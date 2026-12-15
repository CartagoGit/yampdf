---
id: f-f617e41b
title: "f-211de3b3 S2 follow-up: Each canonical template and meaningful section has a distinct optimized local visual identity"
kind: feat
status: done
type: proposal
track: preview
date: 2026-12-13
follows: f-211de3b3 S2
shipped-in:
  - "998b16349dd2660886762eede88615bdc9b9a7c0"
---

# f-f617e41b — f-211de3b3 S2 follow-up: Each canonical template and meaningful section has a distinct optimized local visual identity

## goal

Meet the criteria mai-code-2-flash found unmet in f-211de3b3 S2:

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at desktop and mobile and proves no thumbnail is broken, repeated, stretched or responsible for horizontal overflow.: design spec bailed at native HTML/CSS Preview startup because CDP WebSocket did not open within 3000 ms

## why

The review of f-211de3b3 S2 delegated these criteria here (follow-up), so the reviewed proposal closes and this work is queued in ready.

## non-goals

- Reopening f-211de3b3: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Each canonical template and meaningful section has a distinct optimized local visual identity
- **Status**: done
- **Files**: `apps/preview/src/client/media.ui.ts`, `apps/preview/src/client/template-manager.ui.ts`, `apps/preview/templates/data-variants.registry.json`, `apps/preview/templates/badge.template.json`, `apps/preview/templates/case-study.template.json`, `apps/preview/templates/catalog.template.json`, `apps/preview/templates/certificate.template.json`, `apps/preview/templates/event-ticket.template.json`, `apps/preview/templates/invoice.template.json`, `apps/preview/templates/label.template.json`, `apps/preview/templates/labels.template.json`, `apps/preview/templates/lookbook.template.json`, `apps/preview/templates/magazine.template.json`, `apps/preview/templates/menu.template.json`, `apps/preview/templates/mixed.template.json`, `apps/preview/templates/portfolio.template.json`, `apps/preview/templates/proposal.template.json`, `apps/preview/templates/recipe.template.json`, `apps/preview/templates/report.template.json`, `apps/preview/templates/shipping-label.template.json`, `apps/preview/templates/unicode.template.json`, `apps/preview/public/template-assets/architecture.webp`, `apps/preview/public/template-assets/botanical.webp`, `apps/preview/public/template-assets/objects.webp`, `apps/preview/public/template-assets/people.webp`, `apps/preview/public/template-assets/product.webp`, `apps/preview/public/template-assets/workspace.webp`, `apps/preview/public/template-assets/provenance.json`, `apps/preview/tests/sdk-media.spec.ts`, `apps/preview/tests/design.spec.ts`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "`bun test apps/preview/tests/design.spec.ts --bail` exits 0 at desktop and mobile and proves no thumbnail is broken, repeated, stretched or responsible for horizontal overflow. — proven by apps/preview/tests/sdk-media.spec.ts, apps/preview/tests/design.spec.ts"
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @d93fec9
- ledger: {"activeMs":309546,"agent":"gpt-6-luna","at":"2026-12-15T18:25:36.546Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/f-f617e41b-S1-G2/verify-responsive-gallery-image-fit","wallMs":309546}
- shipped-in: `df276ccbec84`
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @d93fec9
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @d93fec9
- criterion-evidence: 1 pass apps/preview/tests/design.spec.ts @d93fec9
- review-log: approved by mai-code-2-flash — verified at 998b16349dd2, validate exit 0 and tests 24/24 claimed, no recorded run cited; acceptance 1/1: (1) Retained exact d93fec9 receipt f-f617e41b-unit-design.log: 24 pass, 0 fail, 816 assertions at 1440, 1280 and 390. Computed cover/contain extends existing loade… — Live delendai validate exit 0. Independently inspected the exact Design receipt and unchanged scope since 998b16349; no browser suite rerun.

## acceptance

- `bun test apps/preview/tests/design.spec.ts --bail` exits 0 at desktop and mobile and proves no thumbnail is broken, repeated, stretched or responsible for horizontal overflow.
