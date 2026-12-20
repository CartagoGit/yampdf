---
id: x-df1e30ef
title: "Fetch certified historical worker tags in every Docs build checkout"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-20
delendai-version: 0.4.36
createdAt: 2026-12-20T23:49:53.633Z
---

# x-df1e30ef — Fetch certified historical worker tags in every Docs build checkout

## goal

Allow exact-revision Docs certification and refresh builds to validate every independently adopted native worker release tag.

## why

Hosted docs-suite at 9f332e16 passed the Docs tests and build, then failed the final validate gate because the shallow checkout lacked refs/tags/v0.37.0 required by Go, .NET and Java adopted worker manifests. Both existing build-docs callers default to a shallow checkout.

## non-goals

- Do not weaken release tag/provenance validation, alter the exact checked-out revision, persist checkout credentials or rebuild historical artifacts.

## slices

- global_gate: none

### S1 — Require complete tag history in both existing Docs workflow callers
- **Status**: review
- **Files**: `.github/workflows/pr.yml`, `.github/workflows/docs.yml`, `tools/scripts/ci/workflows.script.ts`
- **Gate**: type
- **Decisions**: Set fetch-depth to zero on the PR Docs suite and refresh Docs exact-revision checkout. Extend the existing shared structural CI workflow audit to require full history and disabled credential persistence on both callers; keep the existing exact revision guards. Verify the regression against shallow checkout mutations in each caller and run the canonical validation gate.
- acceptance:
  - "Run `bun tools/scripts/ci/workflows.script.ts` and show it passes for both exact full-history Docs callers and rejects shallow checkout mutations independently."
  - "Run `bun run validate`, `bun run typecheck` and `git diff --check`; retain exact Docs revision and no persisted checkout credentials. Hosted re-certification is required on the corrected develop source before promotion."
- shipped-in: `3543fd153bc8`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/ci/workflows.script.ts` and show it passes for both exact full-history Docs callers and rejects shallow checkout mutations independently.
- Run `bun run validate`, `bun run typecheck` and `git diff --check`; retain exact Docs revision and no persisted checkout credentials. Hosted re-certification is required on the corrected develop source before promotion.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":78000,"agent":"gpt-6.2-sol","at":"2026-12-20T23:49:59.267Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-df1e30ef-all/docs-history-checkout","wallMs":78000}
