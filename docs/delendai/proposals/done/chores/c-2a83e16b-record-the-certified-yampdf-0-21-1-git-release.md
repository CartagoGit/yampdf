---
id: c-2a83e16b
title: "Record the certified YamPdf 0.21.1 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T01:57:28.943Z
shipped-in:
  - "920f5f7a29e8"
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
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Merge the exact origin/main promotion into the owned unit, run the existing Release Engine recorder against the verified annotated project tag, and integrate through certified DelendAI publication.
- acceptance:
  - "`git merge-base --is-ancestor 5c6526ad932e0bb0ad0beba79cd000773b83c244 HEAD` proves that the recording unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=5c6526ad932e0bb0ad0beba79cd000773b83c244 --tag=v0.21.1` is idempotent and preserves the published registry map."
  - "`bun run validate` succeeds after recording the exact tag."
- ledger: {"activeMs":202270,"agent":"gpt-6-luna","at":"2026-12-14T01:59:19.270Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-2a83e16b-S1/record-v0211-git-release","wallMs":202270}
- shipped-in: `920f5f7a29e8`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 920f5f7a29e8, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g27): exit 0 (the promoted revision 5c6526ad932e0bb0ad0beba79cd000773b83c244 is an a… (2) Ran the exact command TWICE in the review worktree: both exit 0 (each ending with the component summary java 0.1.8 / preview 0.5.3 / runner 0.1.4). Idempotency… (3) Ran immediately after the two recording runs: exit 0 with verdict "validate: PASS" on the recorded state; re-ran on the restored delivered tree after the guard… — All three acceptance commands executed verbatim in the review worktree at the tree containing delivery 920f5f7a29e8 (ancestor of HEAD; the other listed commits are the transition chore and the create-unit merge). Gate type additionally green: bun run typecheck exit 0. tests 3/3 = the three acceptance commands each exiting 0. Non-goals hold: no release state semantics changed beyond what the slice's own record command writes; the shared checkout was never modified.
- review-attribution: gpt-6-luna from merge: land refs/heads/wip/implement/gpt-6-luna/c-2a83e16b-S1/record-v0211-git-release on develop (refs/heads/wip/implement/gpt-6-luna/c-2a83e16b-S1/record-v0211-git-release) (920f5f7a29e86cf3efb61ad1691e2eefc4e229d3), opened by mai-code-2-flash

## acceptance

- `git merge-base --is-ancestor 5c6526ad932e0bb0ad0beba79cd000773b83c244 HEAD` proves that the recording unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=5c6526ad932e0bb0ad0beba79cd000773b83c244 --tag=v0.21.1` is idempotent and preserves the published registry map.
- `bun run validate` succeeds after recording the exact tag.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T01:57:25.155Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-2a83e16b-all-G2/work"}
