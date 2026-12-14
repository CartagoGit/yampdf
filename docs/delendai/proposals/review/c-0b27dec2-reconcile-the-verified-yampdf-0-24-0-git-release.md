---
id: c-0b27dec2
title: "Reconcile the verified YamPdf 0.24.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T16:04:22.832Z
---

# c-0b27dec2 — Reconcile the verified YamPdf 0.24.0 Git release

## goal

Include the validated main promotion in develop and record the exact Git tag, component versions and release provenance.

## why

Protected promotion #51 merged develop eb793a6b87a70dc8bb4d0748145d48b57d42ac91 into main 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 after exact successful PR certification. Record the release after verifying the annotated tag and linked GitHub Release notes.

## non-goals

- Creating or moving tags within the reconciliation unit.
- Changing component versions, lifecycle stage or registry publication receipts.

## slices

- global_gate: none

### S1 — Follow the certified main promotion and record the Git receipt
- **Status**: review
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Verify v0.24.0 independently against the remote main promotion. Include the exact promoted commit in the owned unit and use the Release Engine record command. Preserve registry fields. Record public npm evidence separately after registry attestation.
- acceptance:
  - "`git merge-base --is-ancestor 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 HEAD` proves the unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 --tag=v0.24.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte."
  - "`bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger."
- shipped-in: `0c37e2a36085`
- review-state: in_review
- review-implementer: gpt-6-luna

## acceptance

- `git merge-base --is-ancestor 88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 HEAD` proves the unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=88b8cdd3f16a8528efbd48bde4d3538cf1aac7b7 --tag=v0.24.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte.
- `bun run validate` and `bun run typecheck` pass. The certified develop delivery includes the promoted revision and records the matching release ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":254407,"agent":"gpt-6-luna","at":"2026-12-14T16:04:27.439Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-0b27dec2-all-G2/record-prealpha-0-24-0","wallMs":254407}
