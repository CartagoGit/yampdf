---
id: c-2a83e16b
title: "Record the certified YamPdf 0.21.1 Git release"
kind: chore
status: review
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T01:57:28.943Z
---

# c-2a83e16b — Record the certified YamPdf 0.21.1 Git release

## goal

Reconcile the exact approved main merge into develop and record the tagged Git release and its component versions in the Release Engine ledger.

## why

Protected promotion PR 48 merged certified candidate 1ed6ac1a into main at 5c6526ad932e0bb0ad0beba79cd000773b83c244. The canonical Git release ledger must record that exact annotated tag while registry publication retains its independent receipt.

## non-goals

- Claiming a registry publication before npm confirms it or changing any component versions by hand.

## slices

- global_gate: none

### S1 — Reconcile the promoted revision and record the annotated release
- **Status**: pending
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Merge the exact origin/main promotion into the owned unit, run the existing Release Engine recorder against the verified annotated project tag, and integrate through certified DelendAI publication.
- acceptance:
  - "`git merge-base --is-ancestor 5c6526ad932e0bb0ad0beba79cd000773b83c244 HEAD` proves that the recording unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=5c6526ad932e0bb0ad0beba79cd000773b83c244 --tag=v0.21.1` is idempotent and preserves the published registry map."
  - "`bun run validate` succeeds after recording the exact tag."
- ledger: {"activeMs":202270,"agent":"gpt-6-luna","at":"2026-12-14T01:59:19.270Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-2a83e16b-S1/record-v0211-git-release","wallMs":202270}
- shipped-in: `920f5f7a29e8`

## acceptance

- `git merge-base --is-ancestor 5c6526ad932e0bb0ad0beba79cd000773b83c244 HEAD` proves that the recording unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=5c6526ad932e0bb0ad0beba79cd000773b83c244 --tag=v0.21.1` is idempotent and preserves the published registry map.
- `bun run validate` succeeds after recording the exact tag.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T01:57:25.155Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-2a83e16b-all-G2/work"}
