---
id: x-5bbf81b7
title: "Generate the repository package directory from verified distribution identities"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T20:50:31.864Z
---

# x-5bbf81b7 — Generate the repository package directory from verified distribution identities

## goal

Link the Pages dashboard directly from the repository banner and index every published SDK alongside its own guide.

## why

The static table still calls Java pending, omits Ruby and C/C++ and makes the live Pages dashboard difficult to find. External registries do not populate the GitHub Packages sidebar.

## non-goals

- No registry mirroring, credentials or production deployment.

## slices

- global_gate: none

### S1 — Generate registry links and reject README drift offline
- **Status**: review
- **Files**: `README.md`, `new:tools/scripts/docs/sdk-directory.script.ts`, `new:tools/scripts/docs/sdk-directory.spec.ts`, `tools/scripts/validate/validate.script.ts`
- **Gate**: type
- **Decisions**: Use the same package resolver as the dashboard and the declared packageReadme for consumer guides. Link public distribution evidence without copying version numbers.
- acceptance:
  - "Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and `bun run validate` with the generated directory and stale-content fixtures."
- shipped-in: `e230506f5b6c`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/docs/sdk-directory.spec.ts` and `bun run validate` with the generated directory and stale-content fixtures.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":225014,"agent":"gpt-6.3-astra","at":"2026-12-29T20:50:40.986Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-5bbf81b7-all/public-sdk-directory","wallMs":225014}
