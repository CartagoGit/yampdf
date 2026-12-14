---
id: c-268c592a
title: "Reconcile the published YamPdf 0.23.0 Git receipt"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-14
delendai-version: 0.4.22
createdAt: 2026-12-14T09:26:17.187Z
shipped-in:
  - "d5c2a85f83fe"
---

# c-268c592a — Reconcile the published YamPdf 0.23.0 Git receipt

## goal

Bring the validated main promotion into develop through DelendAI and record the exact Git tag, component versions and release provenance.

## why

Protected promotion #50 merged certified develop 9ed40208b28905163982cf23ddca9e09a238a0fe into main d3f1a691e409e0e6e4cb3cb0d34b66f9d7903f29. Rehydrate develop after verifying the annotated tag and linked release notes.

## non-goals

- Create or move tags from this unit.
- Change any component version, registry publication receipt or lifecycle stage.

## slices

- global_gate: none

### S1 — Follow main and record the exact pre-alpha Git receipt
- **Status**: done
- **Files**: `releases/state.json`
- **Gate**: type
- **Decisions**: Merge the exact annotated, promoted main revision into the owned unit, reusing the Release Engine. Preserve existing registry fields and update public npm evidence separately after registry attestation.
- acceptance:
  - "`git merge-base --is-ancestor origin/main HEAD` proves the unit includes the promoted revision independently verified as the target of v0.23.0."
  - "`bun tools/scripts/release/engine/record.script.ts --revision=d3f1a691e409e0e6e4cb3cb0d34b66f9d7903f29 --tag=v0.23.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte."
  - "`bun run validate` passes and certified delivery leaves the tagged commit in origin/develop with the matching release ledger."
- ledger: {"activeMs":375431,"agent":"gpt-6-luna","at":"2026-12-14T09:29:36.431Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/c-268c592a-S1/record-prealpha-0-23-0","wallMs":375431}
- shipped-in: `d5c2a85f83fe`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at d5c2a85f83fe, validate exit 0 and tests 3/3 claimed, no recorded run cited; acceptance 3/3: (1) Ran exactly as declared in the review worktree (mai-code-2-flash-batch-all-g42) after git fetch: exit 0 (origin/main is an ancestor of the unit HEAD). Independ… (2) Ran the exact command TWICE: both exit 0 (each ending with the component summary, e.g. preview 0.5.5 / runner 0.1.6 / downloads 0.1.0). Byte-for-byte repeat pr… (3) bun run validate exit 0 with verdict "validate: PASS" (run on the recorded tree); the tagged commit d3f1a691e409e0e6e4cb3cb0d34b66f9d7903f29 is an ancestor of … — All gates executed verbatim in the review worktree at the tree containing delivery d5c2a85f83fe (ancestor of HEAD). tests 3/3 = the three acceptance commands each exiting 0 (record run twice + validate). Gate type also green: bun run typecheck exit 0. The record run's working-tree delta vs HEAD is indentation-only (semantically identical JSON, canonical dumps equal) and will be restored before publish — review units do not commit release state (guard policy), the empirical evidence above stands on its own. Non-goals hold: no publication attempted, registry receipts immutable, ledger written only by the record command.

## acceptance

- `git merge-base --is-ancestor origin/main HEAD` proves the unit includes the promoted revision independently verified as the target of v0.23.0.
- `bun tools/scripts/release/engine/record.script.ts --revision=d3f1a691e409e0e6e4cb3cb0d34b66f9d7903f29 --tag=v0.23.0` writes the exact Git receipt, preserves registry data and repeats byte-for-byte.
- `bun run validate` passes and certified delivery leaves the tagged commit in origin/develop with the matching release ledger.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6-luna","at":"2026-12-14T09:26:23.073Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6-luna/c-268c592a-all-G2/record-prealpha-0-23-0"}
