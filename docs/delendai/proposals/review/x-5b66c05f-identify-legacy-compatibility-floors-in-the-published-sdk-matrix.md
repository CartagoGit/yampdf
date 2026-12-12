---
id: x-5b66c05f
title: "Identify legacy compatibility floors in the published SDK matrix"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-12
delendai-version: 0.4.20
createdAt: 2026-12-12T21:06:43.462Z
---

# x-5b66c05f — Identify legacy compatibility floors in the published SDK matrix

## goal

Display the Go and .NET legacy compatibility floors explicitly in both documentation locales.

## why

The canonical support matrix records the Go 1.21 and .NET 8 minimums as legacy compatibility checks in notes. The documentation consumes the measured minimum and tested versions but its uniform minimum label drops this distinction. Preserve that meaning in English and Spanish without making runtime support or publication claims from legacy tests.

## non-goals

- Changing any measured runtime version or package target
- Changing release or registry publication state
- Inferring vendor lifecycle from SDK compatibility tests

## slices

- global_gate: none

### S1 — Carry legacy floor metadata into the bilingual compatibility cards
- **Status**: review
- **Files**: `docs/planning/support-matrix.json`, `apps/docs/src/data/distribution.service.ts`, `apps/docs/src/components/distribution-page.component.tsx`, `apps/docs/src/i18n/site.constant.ts`, `apps/docs/tests/distribution.spec.ts`, `apps/docs/tests/site-build.spec.ts`
- **Gate**: type
- **Decisions**: Add a legacyMinimum marker alongside the existing minimum in the canonical matrix. Use it to choose the localized floor label in the documentation. Do not copy release or runtime facts into translation strings or parse English notes.
- acceptance:
  - "`bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves that Go and .NET show legacy floors in both locales while other runtimes retain the standard minimum label."
  - "`bun run typecheck` and `bun run validate` pass."
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @e3315bf
- ledger: {"activeMs":80872,"agent":"gpt-6.2-sol","at":"2026-12-12T21:10:45.872Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-5b66c05f-S1/identify-legacy-compatibility-floors-in-the","wallMs":80872}
- shipped-in: `9b186c55c21f`
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 fail apps/docs/tests/distribution.spec.ts @e3315bf

## acceptance

- `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves that Go and .NET show legacy floors in both locales while other runtimes retain the standard minimum label.
- `bun run typecheck` and `bun run validate` pass.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-12T21:06:51.781Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-5b66c05f-all/work"}
