---
id: c-134a63cb
title: "Reconcile the verified YamPdf 0.25.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T17:37:51.153Z
---

# c-134a63cb — Reconcile the verified YamPdf 0.25.0 Git release

## goal

Include the validated main promotion in develop and record the exact Git tag, component versions and release provenance.

## why

Protected promotion #52 merged develop 552549cd84c45dd5f79ea7875c331a3966c1fbc4 into main 853f4acb45f4e64fc26bfac78891f29ff9e47b71 after exact successful PR certification. Record the release after verifying the annotated tag and linked GitHub Release notes.

## non-goals

- Creating or moving tags within the reconciliation unit.
- Changing component versions, lifecycle stage or registry publication receipts.

## slices

- global_gate: none

### S1 — Follow the certified main promotion and record the Git receipt
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Verify v0.25.0 independently against the remote main promotion. Include the exact promoted commit in the owned unit and use the Release Engine record command. Preserve registry fields. Record public npm evidence separately after registry attestation.
- acceptance:
  - "`git merge-base --is-ancestor 853f4acb45f4e64fc26bfac78891f29ff9e47b71 HEAD` proves the unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=853f4acb45f4e64fc26bfac78891f29ff9e47b71 --tag=v0.25.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte."
  - "`bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger."
- shipped-in: `b20dac712ded`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `git merge-base --is-ancestor 853f4acb45f4e64fc26bfac78891f29ff9e47b71 HEAD` proves the unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=853f4acb45f4e64fc26bfac78891f29ff9e47b71 --tag=v0.25.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte.
- `bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":250218,"agent":"gpt-6-luna","at":"2026-12-14T17:37:55.482Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-134a63cb-all-G2/record-prealpha-0-25-0","wallMs":250218}
