---
id: c-e5a56ca0
title: "Reconcile and record the certified YamPdf 0.27.0 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.25
createdAt: 2026-12-14T22:20:38.464Z
---

# c-e5a56ca0 — Reconcile and record the certified YamPdf 0.27.0 Git release

## goal

Bring the exact main promotion into develop through a certified unit and record the 0.27.0 Git release in the single Release Engine ledger.

## why

Protected PR 54 merged certified candidate de0c3f1b26323702bc8372ba7a20ef0724525432 into main at 52749228fe0a12b0c3b67c461e74ae1e8b159efd. The canonical Git release and annotated component tags are public. Registry evidence is recorded separately.

## non-goals

- Do not infer registry publication, change release versions, or redeploy artifacts from the recording unit.

## slices

- global_gate: none

### S1 — Reconcile protected main and record the annotated project release
- **Status**: pending
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Merge the verified exact origin/main SHA into the owned unit and use the Release Engine recorder against the public annotated project tag. Integrate with Delendai certification.
- acceptance:
  - "`git merge-base --is-ancestor 52749228fe0a12b0c3b67c461e74ae1e8b159efd HEAD` proves that the recording unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=52749228fe0a12b0c3b67c461e74ae1e8b159efd --tag=v0.27.0` is idempotent and preserves the published registry map."
  - "`bun run validate` succeeds after recording the tag."
- shipped-in: `514e5d36bc90`

## acceptance

- `git merge-base --is-ancestor 52749228fe0a12b0c3b67c461e74ae1e8b159efd HEAD` proves that the recording unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=52749228fe0a12b0c3b67c461e74ae1e8b159efd --tag=v0.27.0` is idempotent and preserves the published registry map.
- `bun run validate` succeeds after recording the tag.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":500547,"agent":"gpt-6-luna","at":"2026-12-14T22:25:12.547Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/c-e5a56ca0-all-G2/record-0-27-0-release","wallMs":500547}
