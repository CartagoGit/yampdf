---
id: c-7093dda8
title: "Rehydrate develop and record certified YamPdf 0.38.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-20
delendai-version: 0.4.35
createdAt: 2026-12-20T18:40:29.367Z
---

# c-7093dda8 — Rehydrate develop and record certified YamPdf 0.38.0 Git release

## goal

Reconcile the validated main merge and record its actual Git release using the Release Engine without altering independent registry publication evidence.

## why

PR76 released v0.38.0 at feec4a1eaaaf559400cea4782e4422b7b7a8d599; develop must retain main ancestry and mechanically recorded component identities before independent PHP public observation.

## non-goals

- No new tags, package publication, registry writes or manual version edits.
- Preserve existing npm0.15.1 receipt/history, PHP qualification and all historical reservations; actual PHP publication is a subsequent observer slice.

## slices

- global_gate: none

### S1 — Merge certified main and record exact released Git identities
- **Status**: review
- **Files**: `releases/state.json`, `docs/distribution.md`
- **Gate**: type
- **Decisions**: Fetch exact main and annotated tags; merge the certified main release into this isolated official unit, then run record.script.ts --revision=feec4a1eaaaf559400cea4782e4422b7b7a8d599 --tag=v0.38.0 according to its actual CLI. Preserve registry evidence and immutable qualifications byte-for-byte; only generated Git release projections change. Validate and officially deliver before observer implementation. Document the distinct post-tag rehydration/Git recording step and retention of separately verified registry publication evidence in the existing distribution procedure.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=feec4a1eaaaf559400cea4782e4422b7b7a8d599 --tag=v0.38.0` and `bun run validate`; exact released source must be feec4a1eaaaf559400cea4782e4422b7b7a8d599."
  - "Run `git diff -- releases/state.json` and compare prior npm receipt/history, qualifications and reservation evidence before/after; retain npm public0.15.1 with no inferred PHP publication."
- shipped-in: `814fca75556b`
- review-state: in_review
- review-implementer: gpt-6.1-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=feec4a1eaaaf559400cea4782e4422b7b7a8d599 --tag=v0.38.0` and `bun run validate`; exact released source must be feec4a1eaaaf559400cea4782e4422b7b7a8d599.
- Run `git diff -- releases/state.json` and compare prior npm receipt/history, qualifications and reservation evidence before/after; retain npm public0.15.1 with no inferred PHP publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":695406,"agent":"gpt-6.1-sol","at":"2026-12-20T18:40:42.287Z","generation":1,"models":[{"model":"gpt-6.1-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.1-sol/c-7093dda8-all-G7/rehydrate-record-0-38","wallMs":695406}
