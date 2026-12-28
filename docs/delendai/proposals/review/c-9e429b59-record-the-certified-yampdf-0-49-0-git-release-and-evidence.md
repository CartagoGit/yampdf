---
id: c-9e429b59
title: "Record the certified YamPdf 0.49.0 Git release and evidence"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.50
createdAt: 2026-12-28T06:13:17.926Z
---

# c-9e429b59 — Record the certified YamPdf 0.49.0 Git release and evidence

## goal

Import the exact certified main merge and record the ordinary v0.49.0 pre-alpha Git release and its independent component tags.

## why

Develop and the Release Engine must use the exact certified baseline while npm publication and the other registry channels keep independent evidence.

## non-goals

- No registry writes or production deployment from this ledger unit.
- No public installation claims inferred from tags or private rehearsals.

## slices

- global_gate: none

### S1 — Record the promoted revision and exact annotated release tags
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.49.0.md`
- **Gate**: none
- **Decisions**: Import the certified main merge into the owned unit. Use the existing Release Engine recorder and preserve all previous public registry receipts. Keep release certification links and the public consumer matrix separate from package availability.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=7015aa4ded4e1e710f0a0a6dbe1120a9f41fb54b --tag=v0.49.0` twice and compare the recorded bytes."
  - "Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.49.0` on the resulting ledger."
- shipped-in: `002fe52ec059`
- ledger: {"activeMs":346683,"agent":"gpt-6.2-sol","at":"2026-12-28T06:16:20.683Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/c-9e429b59-S1/record-the-certified-yampdf-0-49-0-git-release","wallMs":346683}
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=7015aa4ded4e1e710f0a0a6dbe1120a9f41fb54b --tag=v0.49.0` twice and compare the recorded bytes.
- Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.49.0` on the resulting ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-28T06:13:24.160Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/c-9e429b59-all/record-v0.49.0"}
