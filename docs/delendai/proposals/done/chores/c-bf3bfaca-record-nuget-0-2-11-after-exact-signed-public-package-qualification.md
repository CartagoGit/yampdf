---
id: c-bf3bfaca
title: "Record NuGet 0.2.11 after exact signed public package qualification"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:51:01.176Z
shipped-in:
  - "b772cbef7012"
---

# c-bf3bfaca — Record NuGet 0.2.11 after exact signed public package qualification

## goal

Record verified public NuGet evidence for the independently released package from YamPdf 0.47.0.

## why

The exact NuGet version became public after the protected publication workflow exceeded its observation window. Recover it from the original candidate and an isolated public install.

## non-goals

- No new tags, package uploads, or claims for other registries.

## slices

- global_gate: none

### S1 — Record signed NuGet archive and ordinary consumer proof
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/nuget-public-0.2.11.md`
- **Gate**: none
- **Decisions**: Use the original protected run, immutable candidate, repository signature verification and the isolated consumer. Never repeat the upload during recovery.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-nuget.script.ts --recover-public-proof=CHECKPOINT_JSON --record` to verify candidate provenance, NuGet signatures and public consumer proof."
  - "Run `bun run validate` and verify the resulting public distribution entry."
- shipped-in: `b772cbef7012`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at b772cbef7012, validate exit 0 and tests 5/5 claimed, no recorded run cited; acceptance 2/2: (1) Re-ran the exact recovery verifier read-only from the checkpoint candidate and public consumer proof; matched commit 8024d9e, promotion 90, original run 522027… (2) bun run validate passed and the resolved distribution entry reports YamPdf 0.2.11 published from nuget.org, with the exact install command, package URL, public… — Approved. The recovery path verifies the original signed candidate and exact public installed proof without another upload. Existing 0.2.9 publication history and unrelated registry receipts are preserved; the exact retry is inert per focused tests.

## acceptance

- Run `bun tools/scripts/release/engine/record-nuget.script.ts --recover-public-proof=CHECKPOINT_JSON --record` to verify candidate provenance, NuGet signatures and public consumer proof.
- Run `bun run validate` and verify the resulting public distribution entry.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":109000,"agent":"gpt-6.2-sol","at":"2026-12-28T01:51:08.281Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-bf3bfaca-all/nuget-public-record","wallMs":109000}
