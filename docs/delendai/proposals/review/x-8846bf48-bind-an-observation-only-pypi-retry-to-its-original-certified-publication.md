---
id: x-8846bf48
title: "Bind an observation-only PyPI retry to its original certified publication"
kind: fix
status: review
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T22:31:30.789Z
---

# x-8846bf48 — Bind an observation-only PyPI retry to its original certified publication

## goal

Record one certified publication and its subsequent successful same-run observation. Reject mismatched runs, sources, jobs, artifacts and uploads.

## why

After pip initially saw a stale index the observer could rerun without another upload. Its public proof has the new attempt suffix while the publication and private qualification are immutable in the previous attempt.

## non-goals

- Do not republish packages, change qualification hashes or treat missing receipts as public proof.

## slices

- global_gate: none

### S1 — Admit exact Python observer retries and record component release evidence
- **Status**: review
- **DependsOn**: [c-54c5b3ff]
- **Files**: `tools/scripts/release/engine/record-pypi.script.ts`, `tools/scripts/release/engine/tests/record-pypi.spec.ts`, `releases/state.json`
- **Gate**: type
- **Decisions**: Validate the first attempt and qualifying publisher, require the same protected GitHub run with the exact source and successful observation, and preserve both attempt identities. Reconcile independently verified receipts for v0.70.1.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/record-pypi.spec.ts` with both valid and mismatched retry evidence."
  - "Run `bun run validate` and verify the component ledger against public downloads."
- shipped-in: `549808ff37a3`
- review-state: in_review
- review-implementer: gpt-6.3-astra

## acceptance

- Run `bun test tools/scripts/release/engine/tests/record-pypi.spec.ts` with both valid and mismatched retry evidence.
- Run `bun run validate` and verify the component ledger against public downloads.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":376000,"agent":"gpt-6.3-astra","at":"2026-12-30T22:31:38.285Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-8846bf48-all/proof-retry","wallMs":376000}
