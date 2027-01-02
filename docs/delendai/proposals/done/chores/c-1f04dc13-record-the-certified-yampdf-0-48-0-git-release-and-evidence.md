---
id: c-1f04dc13
title: "Record the certified YamPdf 0.48.0 Git release and evidence"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-28
delendai-version: 0.4.49
createdAt: 2026-12-28T03:28:49.444Z
shipped-in:
  - "5e96482b3ae0"
---

# c-1f04dc13 — Record the certified YamPdf 0.48.0 Git release and evidence

## goal

Import the exact certified main merge and record the ordinary v0.48.0 pre-alpha Git release and its independent component tags.

## why

Develop and the Release Engine must use the exact certified baseline while npm publication and the other registry channels keep independent evidence.

## non-goals

- No registry writes or production deployment from this ledger unit.
- No public installation claims inferred from tags or private rehearsals.

## slices

- global_gate: none

### S1 — Record the promoted revision and exact annotated release tags
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.48.0.md`
- **Gate**: none
- **Decisions**: Import the certified main merge into the owned unit. Use the existing Release Engine recorder and preserve all previous public registry receipts. Keep release certification links and the public consumer matrix separate from package availability.
- acceptance:
  - "Run `bun tools/scripts/release/engine/record.script.ts --revision=6de7d4b621d21d0b76ffae4ad30ce08a73a2f88c --tag=v0.48.0` twice and compare the recorded bytes."
  - "Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.48.0` on the resulting ledger."
- shipped-in: `5e96482b3ae0`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at 5e96482b3ae0, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) Exact v0.48.0 recorder replayed twice from historical bf456a08e checkout; both SHA-256 values ef4e4126 equal shipped 5e96482b3ae0 ledger bytes. Annotated tag p… (2) bun run validate and typecheck passed in complete review unit; retained git-record-public-matrix.json binds v0.48.0 to exact main commit and delivered ledger w… — Historical matrix artifact used because current matrix command targets latest release; no publication.

## acceptance

- Run `bun tools/scripts/release/engine/record.script.ts --revision=6de7d4b621d21d0b76ffae4ad30ce08a73a2f88c --tag=v0.48.0` twice and compare the recorded bytes.
- Run `bun run validate` and `bun tools/scripts/package/public-distribution-matrix.script.ts --tag=v0.48.0` on the resulting ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":252000,"agent":"gpt-6.2-sol","at":"2026-12-28T03:28:56.094Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/c-1f04dc13-all/record-0480-git-release","wallMs":252000}
