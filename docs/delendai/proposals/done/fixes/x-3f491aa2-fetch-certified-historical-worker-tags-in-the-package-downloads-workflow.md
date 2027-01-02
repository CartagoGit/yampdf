---
id: x-3f491aa2
title: "Fetch certified historical worker tags in the package downloads workflow"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.47
createdAt: 2026-12-27T13:14:32.852Z
shipped-in:
  - "6654e090d1325e00d37dc47399bbc4bba9ddfafb"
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
- **Status**: done
- **Files**: `.github/workflows/package-downloads.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and confirm it detects a shallow package-downloads checkout."
  - "Run `bun run validate` with historical worker tags available."
- shipped-in: `928938d8051e`
- ledger: {"activeMs":52008,"agent":"gpt-6.2-sol","at":"2026-12-27T13:17:19.008Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aa2-S1/downloads-tag-checkout","wallMs":52008}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 6654e090d132, validate exit 0 and tests 29/29 claimed, no recorded run cited; acceptance 2/2: (1) At delivering merge 6654e090d1325e00d37dc47399bbc4bba9ddfafb, `bun tools/scripts/ci/workflows.script.ts` passed; it reports `package-downloads.yml collect prov… (2) At delivering merge 6654e090d1325e00d37dc47399bbc4bba9ddfafb, `bun run validate` completed `validate: PASS`; annotated tag v0.37.0 is present.

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and confirm it detects a shallow package-downloads checkout.
- Run `bun run validate` with historical worker tags available.
