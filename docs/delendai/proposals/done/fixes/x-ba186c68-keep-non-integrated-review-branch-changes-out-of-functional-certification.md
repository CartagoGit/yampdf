---
id: x-ba186c68
title: "Keep non-integrated review-branch changes out of functional certification"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-13
delendai-version: 0.4.21
createdAt: 2026-12-13T15:46:27.987Z
shipped-in:
  - "31530a1c44a0"
---

# x-ba186c68 — Keep non-integrated review-branch changes out of functional certification

## goal

Reuse existing exact certifications after a merge that changed only proposal metadata without ignoring any change that reached the integration branch.

## why

Replaying hosted audit 49121200961.1 on protected merge 5378dd40 after x-c6a8660b removes its 106 redundant candidate paths, but all five surfaces still select. Two side-history commits, 81b10dd0 and 1c9c5e83, contribute non-proposal paths that none of the first-parent integration deltas introduced after the verified source 64670142. The archived replay points at the exact SHA and retained job records.

## non-goals

- Suppress actual changes or subsequent reversions in integration history
- Treat equality of only the final snapshot as proof the integration history was unchanged
- Advance retained certification or bypass the exact candidate gate

## slices

- global_gate: none

### S1 — Attribute only verified metadata publication side histories to the retained baseline
- **Status**: done
- **Files**: `tools/scripts/ci/certification.service.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: For changed-path selection only, restrict side ancestry at a two-parent integration merge whose first-parent delta is nonempty and consists exclusively of proposal records, and whose first-parent chain contains the trusted retained SHA. Continue to walk every first-parent commit and every side history reached by a product-changing merge. Retain the full ancestry in evidence and keep conservative selection for missing baselines, divergent retained records, empty or unknown deltas and substantive changes. A true integration change followed by a revert must still select its surface.
- acceptance:
  - "`bun test tools/scripts/ci/certification.spec.ts --bail` distinguishes a proposal-only publication from a real integrated change or revert, including a side commit later delivered through a substantive merge."
  - "`bun run typecheck` and `bun run validate` exit 0."
- shipped-in: `4b58a9c506a9`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 31530a1c44a0, validate exit 0 and tests 56/56 claimed, no recorded run cited; acceptance 2/2: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g17) at its current HEAD, which contains the re-delivery 31530a1c44a0 (integration m… (2) bun run typecheck exit 0; bun run validate PASS exit 0 in the review worktree. — Delivered substance verified: side ancestry is restricted only at a two-parent integration merge whose first-parent delta is nonempty and exclusively proposal records with the trusted retained SHA on the first-parent chain; every first-parent commit and product-changing side history still walks, full ancestry retained in evidence, and a true integration change followed by a revert still selects (proven by the reversion row). Non-goals hold: no suppression of actual changes or subsequent reversion, no final-snapshot-equality shortcut, no certification advance or candidate-gate bypass (tools/scripts/ci/certification.service.ts + certification.spec.ts only). The re-delivery 31530a1c44a0 is the integration merge of the same implementing unit and my test tree contains it.

## acceptance

- `bun test tools/scripts/ci/certification.spec.ts --bail` distinguishes a proposal-only publication from a real integrated change or revert, including a side commit later delivered through a substantive merge.
- `bun run typecheck` and `bun run validate` exit 0.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":221147,"agent":"gpt-6-luna","at":"2026-12-13T15:46:32.802Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6-luna/x-ba186c68-all/ignore-unpublished-review-side-changes","wallMs":1773147}
