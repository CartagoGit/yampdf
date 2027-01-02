---
id: c-5cf03a01
title: "Record the certified public npm 0.17.1 package and installed proof"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.48
createdAt: 2026-12-27T19:21:46.171Z
shipped-in:
  - "14b8d4925a8a287b6ef9fdacc5c36df642869f18"
---

# c-5cf03a01 — Record the certified public npm 0.17.1 package and installed proof

## goal

Record the public npm 0.17.1 receipt for project v0.44.0 after the exact ordinary installation and disconnected warm render are proven.

## why

GitHub Actions accepted and verified the certified OIDC publication and attached the exact archive. The ledger still lists 0.17.0 pending independent installed verification.

## non-goals

- No registry writes, dist-tag changes or promotions.
- No changes to other package publication receipts.

## slices

- global_gate: none

### S1 — Record the exact public consumer and provenance receipt
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-0.17.1-publication.md`
- **Gate**: none
- **Decisions**: Use the existing npm recording helper with successful exact workflow, public archive identity and public consumer proof. Retain the previous receipt in publication history. Record verified provenance, Preview evidence and ordinary cold and disconnected warm render evidence.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.44.0 ts/v0.17.1 52155225864 1 --consumer-proof=PATH` with exact admitted evidence."
  - "Run `bun run validate` and the read-only public matrix for the npm lane. Verify other publication records are unchanged."
- shipped-in: `e0aa1e2fb780`
- ledger: {"activeMs":49530,"agent":"gpt-6.2-sol","at":"2026-12-27T19:25:11.530Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-5cf03a01-S1/record-npm-0-17-1","wallMs":49530}
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 14b8d4925a8a, validate exit 0 and tests 72/72 claimed, no recorded run cited; acceptance 2/2: (1) Workflow 52155225864 attempt 1 succeeded at commit 0bbbb9a783b7b5e2f691d6c95b1934a3fc7be035 and tarball 0.17.1 is 57309 bytes with SHA256 5176d4759da4bb399a313… (2) Public consumer protocol public-installed-default-render-v1, consumer SHA256 a5b11a36388593d91566dd9d07a087c0633288d0e68fd5a08b38c9430687c9b8 and validate plus… — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer28-public.log and peer28-tests.log: 8 exact historical receipt and live archive checks, 64 recorder and matrix tests, typecheck and validate on 605b58f65. No registry writes.

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.44.0 ts/v0.17.1 52155225864 1 --consumer-proof=PATH` with exact admitted evidence.
- Run `bun run validate` and the read-only public matrix for the npm lane. Verify other publication records are unchanged.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-27T19:21:52.655Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-5cf03a01-all/work"}
