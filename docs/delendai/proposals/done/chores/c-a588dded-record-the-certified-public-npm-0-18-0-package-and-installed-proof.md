---
id: c-a588dded
title: "Record the certified public npm 0.18.0 package and installed proof"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T21:48:48.409Z
shipped-in:
  - "98dec9da05b5bd8cbfeb6663952442d118609124"
---

# c-a588dded — Record the certified public npm 0.18.0 package and installed proof

## goal

Record the public npm 0.18.0 receipt for project v0.45.0 after the exact ordinary installation and disconnected warm render are proven.

## why

GitHub Actions accepted and verified the certified OIDC publication and attached the exact archive. The ledger still lists 0.17.1 pending independent installed verification.

## non-goals

- No registry writes, dist-tag changes or promotions.
- No changes to other package publication receipts.

## slices

- global_gate: none

### S1 — Record the exact public consumer and provenance receipt
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-0.18.0-publication.md`
- **Gate**: none
- **Decisions**: Use the existing npm recording helper with successful exact workflow, public archive identity and public consumer proof. Retain the previous receipt in publication history. Record verified provenance, Preview evidence and ordinary cold and disconnected warm render evidence.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.45.0 ts/v0.18.0 52172677950 1 --consumer-proof=PATH` with exact admitted evidence."
  - "Run `bun run validate` and the read-only public matrix for the npm lane. Verify other publication records are unchanged."
- shipped-in: `7e8f667b74c5`
- ledger: {"activeMs":234186,"agent":"gpt-6.2-sol","at":"2026-12-27T21:54:39.186Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-a588dded-S1/record-npm-0-18-0","wallMs":234186}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 98dec9da05b5, validate exit 0 and tests 47/47 claimed, no recorded run cited; acceptance 2/2: (1) Exact OIDC run, official anonymous registry tarball and SLSA statement agreed. Ordinary npm install and cold and disconnected warm output passed. (2) 47 passed with 369 assertions. Documents gate passed and the isolated TS lane returned verified-publication and passed. Diff and structural comparison preserve… — MAI Code 2 Flash independently approved the exact delivered source diff and verified its historical receipt scope. Executed tests and live verification are implementation evidence.

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.45.0 ts/v0.18.0 52172677950 1 --consumer-proof=PATH` with exact admitted evidence.
- Run `bun run validate` and the read-only public matrix for the npm lane. Verify other publication records are unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T21:48:55.520Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-a588dded-all/work"}
