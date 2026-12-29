---
id: x-a35c9263
title: "Recognize recorded C and C++ publication in the distribution plan"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.52
createdAt: 2026-12-29T00:07:17.369Z
---

# x-a35c9263 — Recognize recorded C and C++ publication in the distribution plan

## goal

Show exact native SDK availability and verify its documentation from the committed public receipt without reinstalling its C and C++ consumers.

## why

The ledger records public 0.18.0 after independent attestation and installation, but the read-only alpha plan always treats native lanes as pending. The observer should distinguish existing availability from the full live alpha matrix.

## non-goals

- Skipping the full live consumer requirement for a milestone, modifying public artifact or registry writes, or implying compatibility with platforms without an attested archive.

## slices

- global_gate: none

### S1 — Project exact committed native availability into the read-only plan and documentation audit
- **Status**: pending
- **Files**: `tools/scripts/package/public-distribution-matrix.script.ts`, `tools/scripts/package/public-distribution-matrix.spec.ts`, `tools/scripts/release/engine/record-alpha-distribution.script.ts`, `tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` with exact receipts and forged identity or digest fixtures."
  - "Run `bun run validate` and `bun run typecheck`. The current public 0.18.0 archive is observable from both native lanes while the fresh milestone consumer requirement remains unchanged."
- criterion-evidence: 1 pass tools/scripts/package/public-distribution-matrix.spec.ts,tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts @e8b80db
- shipped-in: `3dc2b4486c26`
- ledger: {"activeMs":98040,"agent":"gpt-6.2-sol","at":"2026-12-29T00:16:29.040Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-a35c9263-S1/recognize-recorded-c-and-c-publication-in-the","wallMs":98040}

## acceptance

- Run `bun test tools/scripts/package/public-distribution-matrix.spec.ts tools/scripts/release/engine/tests/record-alpha-distribution.spec.ts` with exact receipts and forged identity or digest fixtures.
- Run `bun run validate` and `bun run typecheck`. The current public 0.18.0 archive is observable from both native lanes while the fresh milestone consumer requirement remains unchanged.
