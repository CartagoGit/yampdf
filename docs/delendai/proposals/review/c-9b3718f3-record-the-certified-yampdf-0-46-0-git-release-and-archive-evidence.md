---
id: c-9b3718f3
title: "Record the certified YamPdf 0.46.0 Git release and archive evidence"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-27
delendai-version: 0.4.49
createdAt: 2026-12-27T23:51:25.773Z
---

# c-9b3718f3 — Record the certified YamPdf 0.46.0 Git release and archive evidence

## goal

Import the exact certified main merge and record the ordinary v0.46.0 pre-alpha Git release and its independent component tags.

## why

The promoted main and the next develop release plan must share the exact certified version baseline. Public package receipts require separate ordinary installation evidence.

## non-goals

- No registry writes or production deployment from this ledger unit.
- No public installation claims inferred from tags or private rehearsals.

## slices

- global_gate: none

### S1 — Record the promoted revision and exact annotated release tags
- **Status**: review
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.46.0.md`
- **Gate**: none
- **Decisions**: Import the certified main merge into the owned unit. Use the existing Release Engine recorder and preserve all previous public registry receipts. Keep release certification links and the public consumer matrix separate from package availability.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=c46c504f4eea9a9ed8dfa873420b91b5d715290f --tag=v0.46.0` twice, comparing the recorded bytes and checking exact annotated component tags."
  - "Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.46.0` on the resulting ledger."
- shipped-in: `c74da079518e`
- review-state: in_review
- review-implementer: gpt-6.2-sol

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=c46c504f4eea9a9ed8dfa873420b91b5d715290f --tag=v0.46.0` twice, comparing the recorded bytes and checking exact annotated component tags.
- Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.46.0` on the resulting ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":175295,"agent":"gpt-6.2-sol","at":"2026-12-27T23:51:31.015Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-9b3718f3-all/record-0-46-0-git-release","wallMs":964295}
