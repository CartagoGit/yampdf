---
id: f-c965bed3
title: "f-ce5f1e17 S8 follow-up: Release provisional PDF objects before validating a signed revision"
kind: feat
status: review
type: proposal
track: core
date: 2026-12-11
follows: f-ce5f1e17 S8
---

# f-c965bed3 — f-ce5f1e17 S8 follow-up: Release provisional PDF objects before validating a signed revision

## goal

Deliver f-ce5f1e17 S8, which was added while f-ce5f1e17 was in review:

- The focused optional signing and worker tests pass for certification, distinct approval and trusted verification.: S8 was added while f-ce5f1e17 was in review
- The exact 160000-file profile preserves all page geometry, signature trust, byte prefixes and independent qpdf validity and records the worker memory high-water mark with the same input/output sizes.: S8 was added while f-ce5f1e17 was in review

## why

A proposal in review never returns to work: f-ce5f1e17 S8 is delegated here (follow-up), so the rest of f-ce5f1e17 is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-ce5f1e17: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Release provisional PDF objects before validating a signed revision
- **Status**: pending
- **Files**: `product/yampdf/core/src/pdf/pdf_signer.rs`, `docs/quality.md`
- **Gate**: e2e
- **Decisions**: none
- acceptance:
  - "The focused optional signing and worker tests pass for certification, distinct approval and trusted verification. — proven by a spec `delendai work deliver` runs"
  - "The exact 160000-file profile preserves all page geometry, signature trust, byte prefixes and independent qpdf validity and records the worker memory high-water mark with the same input/output sizes. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":36710,"agent":"gpt-6.2-sol","at":"2026-12-11T15:00:42.710Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-c965bed3-S1/reduce-signing-memory-high-water","wallMs":36710}
- shipped-in: `b7dd8cdb8872`

## acceptance

- The focused optional signing and worker tests pass for certification, distinct approval and trusted verification.
- The exact 160000-file profile preserves all page geometry, signature trust, byte prefixes and independent qpdf validity and records the worker memory high-water mark with the same input/output sizes.
