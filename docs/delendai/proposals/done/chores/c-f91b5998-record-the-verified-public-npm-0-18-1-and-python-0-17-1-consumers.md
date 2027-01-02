---
id: c-f91b5998
title: "Record the verified public npm 0.18.1 and Python 0.17.1 consumers"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T00:30:26.682Z
shipped-in:
  - "41114030dd16180f19bb52a7a612f3c75d498f66"
---

# c-f91b5998 — Record the verified public npm 0.18.1 and Python 0.17.1 consumers

## goal

Record exact independently versioned public packages from the certified YamPdf 0.46.0 promotion, including installation and warm offline rendering proofs.

## why

Ordinary public npm and PyPI installs render successfully. The qualified receipts are needed by the distribution matrix and alpha gate, while protected publisher and attestation evidence binds the specific public bytes.

## non-goals

- No uploads, retagging, lifecycle changes or deployment.

## slices

- global_gate: none

### S1 — Record exact public npm and PyPI proofs while retaining prior receipts
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/npm-pypi-public-0.46.0.md`, `docs/delendai/evidence/crates-public-0.17.1.md`
- **Gate**: none
- **Decisions**: Reuse the exact release recorders. Parity between public artifact hashes, certified candidates and protected workflow provenance must hold before recording. Use the existing failed-run PyPI receipt recovery only when it admits the original upload-bearing attempt and separately verified public proof. Clarify the Rust evidence that the standalone CLI ran without invoking Node or Bun, whose presence in the toolbox was not tested. Preserve every other ecosystem receipt and earlier package versions.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record-npm.script.ts v0.46.0 ts/v0.18.1 52190755297 1` with the exact installed proof."
  - "Run `bun tools/scripts/release/engine/record-pypi.script.ts --tag=python/v0.17.1 --promotion=89 --run=52190769009` with the exact candidate, admitted workflow attempt and required public and private proof arguments."
  - "Run `bun run validate` and verify matching immutable source, npm latest channel and unaffected publication histories."
- shipped-in: `479c6b82ce3b`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 41114030dd16, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 3/3: (1) npm 0.18.1 is recorded with exact tarball digest and public consumer receipt, with cold and warm one-page PDF renders passing. (2) PyPI 0.17.1 attempt 3 is recorded with exact wheel and sdist, attestations, public index visibility, and passing public render proof. (3) Two validate logs pass and peer tests confirm exact source matching, latest channels, and unchanged unrelated publication histories. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer20-public.log, peer20-pypi.log and archived release-0.46.0 exact receipts at 41114030dd1

## acceptance

- Run `bun tools/scripts/release/engine/record-npm.script.ts v0.46.0 ts/v0.18.1 52190755297 1` with the exact installed proof.
- Run `bun tools/scripts/release/engine/record-pypi.script.ts --tag=python/v0.17.1 --promotion=89 --run=52190769009` with the exact candidate, admitted workflow attempt and required public and private proof arguments.
- Run `bun run validate` and verify matching immutable source, npm latest channel and unaffected publication histories.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":504000,"agent":"gpt-6.2-sol","at":"2026-12-28T00:30:32.623Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-f91b5998-all/record-npm-and-pypi-0-46-0-public-proofs","wallMs":504000}
