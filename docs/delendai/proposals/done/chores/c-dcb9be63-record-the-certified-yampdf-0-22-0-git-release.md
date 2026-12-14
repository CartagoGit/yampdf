---
id: c-dcb9be63
title: "Record the certified YamPdf 0.22.0 Git release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.24
createdAt: 2026-12-14T04:09:12.091Z
shipped-in:
  - "e567b40ae934"
---

# c-dcb9be63 — Record the certified YamPdf 0.22.0 Git release

## goal

Reconcile the exact approved main merge into develop and record the tagged Git release and its component versions in the Release Engine ledger.

## why

Protected promotion PR 49 merged certified candidate f9cfb227d into main at 8d46f9ab64a19f29fb4889c9d61b401c3a111e91. The canonical Git release ledger records the exact annotated tag. npm publication retains its independent receipt.

## non-goals

- Changing component versions or recording registry publication without its independent receipt.

## slices

- global_gate: none

### S1 — Reconcile the promoted revision and record the annotated release
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Merge the exact origin/main promotion into the owned unit, run the existing Release Engine recorder against the verified annotated project tag, and integrate through certified DelendAI publication.
- acceptance:
  - "`git merge-base --is-ancestor 8d46f9ab64a19f29fb4889c9d61b401c3a111e91 HEAD` proves that the recording unit includes the promoted revision."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=8d46f9ab64a19f29fb4889c9d61b401c3a111e91 --tag=v0.22.0` is idempotent and preserves the published registry map."
  - "`bun run validate` succeeds after recording the exact tag."
- shipped-in: `e567b40ae934`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at e567b40ae934, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 3/3: (1) git merge-base --is-ancestor 8d46f9ab64a19f29fb4889c9d61b401c3a111e91 HEAD exited 0 (2) record.script for v0.22.0 at revision 8d46f9ab64a19f29fb4889c9d61b401c3a111e91 was run twice; state SHA was identical on the second run, and the published ts 0… (3) bun run validate exited 0 with validate: PASS — Independent review confirmed the exact promoted revision is ancestral. Checkpoint logs record the prior public ts 0.11.4 receipt and its preservation; current releases/state.json retains the 0.11.5 npm receipt plus v0.22.0 Git release and all registry fields. No finish or batch publication performed.

## acceptance

- `git merge-base --is-ancestor 8d46f9ab64a19f29fb4889c9d61b401c3a111e91 HEAD` proves that the recording unit includes the promoted revision.
- `bun tools/scripts/release/engine/record.script.ts --revision=8d46f9ab64a19f29fb4889c9d61b401c3a111e91 --tag=v0.22.0` is idempotent and preserves the published registry map.
- `bun run validate` succeeds after recording the exact tag.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T04:09:17.844Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-dcb9be63-all-G2/work"}
