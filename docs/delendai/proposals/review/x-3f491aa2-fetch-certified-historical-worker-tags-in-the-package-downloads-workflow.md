---
id: x-3f491aa2
title: "Fetch certified historical worker tags in the package downloads workflow"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.47
createdAt: 2026-12-27T13:14:32.852Z
---

# x-3f491aa2 — Fetch certified historical worker tags in the package downloads workflow

## goal

Run the package downloads collector and the full release validation gate in the same hosted checkout.

## why

GitHub Actions run 52068937133 collected statistics and passed focused tests, then failed validation because the default shallow checkout omitted the annotated v0.37.0 Worker Release required by Go, .NET and Java. The tag is present on origin.

## non-goals

- Do not relax release validation or change registry publication.

## slices

- global_gate: none

### S1 — Fetch and assert historical tags in the package downloads checkout
- **Status**: review
- **Files**: `.github/workflows/package-downloads.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and confirm it detects a shallow package-downloads checkout."
  - "Run `bun run validate` with historical worker tags available."
- shipped-in: `928938d8051e`
- ledger: {"activeMs":52008,"agent":"gpt-6.2-sol","at":"2026-12-27T13:17:19.008Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aa2-S1/downloads-tag-checkout","wallMs":52008}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and confirm it detects a shallow package-downloads checkout.
- Run `bun run validate` with historical worker tags available.
