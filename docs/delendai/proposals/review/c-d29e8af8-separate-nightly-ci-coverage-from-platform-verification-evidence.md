---
id: c-d29e8af8
title: "Separate nightly CI coverage from platform verification evidence"
kind: chore
status: review
type: proposal
track: quality
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T20:36:08.057Z
---

# c-d29e8af8 — Separate nightly CI coverage from platform verification evidence

## goal

Make the support matrix and CI audit distinguish platforms absent from the nightly workflow from platforms with separately verified native surfaces.

## why

The support matrix records native Preview and installed TypeScript renderer evidence for macOS ARM64 and Windows x64, while ciTiers.unverified and nightly workflow comments can be read as global platform-support claims. The nightly matrix is Linux-only; that does not erase the separately scoped native receipts or imply every SDK is qualified on those platforms.

## non-goals

- Do not add macOS or Windows to nightly CI or claim universal SDK/platform support.
- Do not change native receipts, release publication state, or actual workflow runner coverage.

## slices

- global_gate: none

### S1 — Clarify platform receipts versus nightly CI exclusions
- **Status**: review
- **Files**: `docs/planning/support-matrix.json`, `.github/workflows/nightly.yml`, `tools/scripts/ci/workflows.script.ts`, `docs/planning/06-quality-ci.md`
- **Gate**: type
- **Decisions**: Rename ciTiers.unverified to a narrowly scoped field such as notInNightlyMatrix, update comments and structural audit output to state that macOS/Windows are not run by nightly, and document that verifiedCombinations remain surface-specific. Preserve the existing Linux-only nightly runtime matrix and all exact native evidence links.
- acceptance:
  - "`bun tools/scripts/ci/workflows.script.ts` exits 0 and describes macOS/Windows as outside nightly execution without calling their separately evidenced platform surfaces unverified."
  - "`bun run validate` exits 0 and validates the support matrix, its consumer, and quality documentation with the renamed nightly-only field."
  - "`bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves the support-matrix derived surface still builds with platform-specific evidence intact."
- criterion-evidence: 3 pass apps/docs/tests/distribution.spec.ts @9dec5c7
- ledger: {"activeMs":59806,"agent":"gpt-6-luna","at":"2026-12-15T03:18:09.806Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-d29e8af8-S1-G2/nightly-platform-evidence","wallMs":59806}
- shipped-in: `f7cfaf2354c0`
- review-state: in_review
- review-implementer: gpt-6-luna
- criterion-evidence: 3 pass apps/docs/tests/distribution.spec.ts @9dec5c7

## acceptance

- `bun tools/scripts/ci/workflows.script.ts` exits 0 and describes macOS/Windows as outside nightly execution without calling their separately evidenced platform surfaces unverified.
- `bun run validate` exits 0 and validates the support matrix, its consumer, and quality documentation with the renamed nightly-only field.
- `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts --bail` proves the support-matrix derived surface still builds with platform-specific evidence intact.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T20:36:17.200Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-d29e8af8-all/nightly-platform-evidence"}
