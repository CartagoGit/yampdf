---
id: x-c8a6dd68
title: "Reuse exact certification after recording derived release metadata"
kind: fix
status: review
type: proposal
track: quality
date: 2026-12-28
delendai-version: 0.4.52
createdAt: 2026-12-28T23:50:47.886Z
---

# x-c8a6dd68 — Reuse exact certification after recording derived release metadata

## goal

Recognize a verified worker adoption and qualified Composer alias as part of recording the exact already-certified release.

## why

The 0.56.0 Git release recording selected Core, Bindings and Preview again after the exact promotion was certified. It copied worker versions from tagged packages and Composer qualification from the released ledger. The existing proof only permits Git version and commit fields.

## non-goals

- Changing public registry receipt trust, approving a new revision without ancestry and retained certification, or excluding unverified state changes.

## slices

- global_gate: none

### S1 — Verify derived release recording fields against their exact tagged source
- **Status**: pending
- **Files**: `tools/scripts/ci/certification.script.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/ci/certification.spec.ts` with valid and forged derived release recording metadata."
  - "Run `bun test tools/scripts/ci/certification.spec.ts` and replay the historical 0.56.0 recording to retain runtime coverage while selecting Docs."
  - "Run `bun run validate` and `bun run typecheck`."
- criterion-evidence: 1 pass tools/scripts/ci/certification.spec.ts @4623ac4
- criterion-evidence: 2 pass tools/scripts/ci/certification.spec.ts @4623ac4
- shipped-in: `e4b398791a8e`
- ledger: {"activeMs":121079,"agent":"gpt-6.2-sol","at":"2026-12-28T23:56:16.079Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-c8a6dd68-S1/reuse-exact-certification-after-recording","wallMs":121079}

## acceptance

- Run `bun test tools/scripts/ci/certification.spec.ts` with valid and forged derived release recording metadata.
- Run `bun test tools/scripts/ci/certification.spec.ts` and replay the historical 0.56.0 recording to retain runtime coverage while selecting Docs.
- Run `bun run validate` and `bun run typecheck`.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T23:50:56.256Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-c8a6dd68-all-G10/certify-derived-release-records"}
