---
id: c-67351973
title: "Record the certified YamPdf 0.47.0 Git release and archive evidence"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T01:29:41.441Z
shipped-in:
  - "bf4bb5aac51c"
---

# c-67351973 — Record the certified YamPdf 0.47.0 Git release and archive evidence

## goal

Import the exact certified main merge and record the ordinary v0.47.0 pre-alpha Git release and its independent component tags.

## why

The promoted main and the next develop release plan must share the exact certified version baseline. Public package receipts require separate ordinary installation evidence.

## non-goals

- No registry writes or production deployment from this ledger unit.
- No public installation claims inferred from tags or private rehearsals.

## slices

- global_gate: none

### S1 — Record the promoted revision and exact annotated release tags
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.47.0.md`
- **Gate**: none
- **Decisions**: Import the certified main merge into the owned unit. Use the existing Release Engine recorder and preserve all previous public registry receipts. Keep release certification links and the public consumer matrix separate from package availability.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=8024d9e695b02b48be229be98fc05bcc8e4b5be9 --tag=v0.47.0` twice and compare the recorded bytes."
  - "Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.47.0` on the resulting ledger."
- shipped-in: `bf4bb5aac51c`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at bf4bb5aac51c, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 2/2: (1) Replayed exact v0.47.0 recorder twice in isolated detached 802d4db3c historical worktree; both SHA-256 values 3a7ab763 equal delivered bf4bb5aac51c ledger byte… (2) bun run validate passed in historical checkout and current review unit; retained git-record-public-matrix.json binds v0.47.0 to 8024d9e6 and delivered bf4bb5aa… — Current matrix command is latest-release only and reports that restriction on old tag; retained historical matrix supplies exact contemporaneous evidence.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=8024d9e695b02b48be229be98fc05bcc8e4b5be9 --tag=v0.47.0` twice and compare the recorded bytes.
- Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.47.0` on the resulting ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":228600,"agent":"gpt-6.2-sol","at":"2026-12-28T01:29:49.306Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-67351973-all/record-0-47-0-git-release","wallMs":228600}
