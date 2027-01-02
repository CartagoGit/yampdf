---
id: x-1c77f031
title: "Wait for the exact public Python wheel in the pip consumer"
kind: fix
status: done
type: proposal
track: general
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:28:58.432Z
shipped-in:
  - "b70ca71c80ff56bc8758d9fecbb9080f6dab67b8"
---

# x-1c77f031 — Wait for the exact public Python wheel in the pip consumer

## goal

Qualify public Python installation when pip briefly sees an older package index after publication.

## why

Release 0.18.7 passed the host Simple index check while the cold toolbox pip client still listed 0.18.6 as latest.

## non-goals

- Registry writes
- Retrying render failures or integrity errors

## slices

- global_gate: none

### S1 — Wait only for an absent version in an otherwise healthy pip index
- **Status**: done
- **Files**: `tools/scripts/package/python-consumer-proof.service.ts`, `tools/scripts/package/python-default-proof.spec.ts`, `tools/scripts/release/engine/pypi-metadata.service.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test tools/scripts/package/python-default-proof.spec.ts tools/scripts/release/engine/tests/pypi-metadata.spec.ts` offline and verify bounded exact-version readiness and no retry of other failures."
- shipped-in: `22451e3d8c55`
- review-state: done
- review-implementer: gpt-6.2-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at b70ca71c80ff, validate exit 0 and tests 13/13 claimed, no recorded run cited; acceptance 1/1: (1) Verified offline package tests passed with bounded 20 attempt exact-version polling and hash checked pip retries only for healthy older indexes — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: Verified using peer23-ready.log and public file hashes in peer23-pypi-archives.log, validation in peer11-validate.log and successful GitHub gate 53238365815

## acceptance

- Run `bun test tools/scripts/package/python-default-proof.spec.ts tools/scripts/release/engine/tests/pypi-metadata.spec.ts` offline and verify bounded exact-version readiness and no retry of other failures.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":95379,"agent":"gpt-6.2-astra","at":"2026-12-30T22:29:01.762Z","generation":1,"models":[{"model":"gpt-6.2-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-astra/x-1c77f031-all/pypi-observe-visibility","wallMs":1119379}
