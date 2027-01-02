---
id: c-b7af8d66
title: "Reconcile the certified application release and activate its Pages handoff"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T21:57:04.182Z
shipped-in:
  - "f8204865816c"
---

# c-b7af8d66 — Reconcile the certified application release and activate its Pages handoff

## goal

Record actual annotated application tags at the certified main merge for the public Pages build.

## why

The dashboard needs the exact released source and a verified distribution ledger.

## non-goals

- No SDK uploads or lifecycle changes.

## slices

- global_gate: none

### S1 — Record the tagged main revision and verify application release notes
- **Status**: done
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.61.0.md`
- **Gate**: type
- **Decisions**: Read the tagged commit twice through the engine and check retained SDK receipts before enabling Pages.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `f8204865816c`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at f8204865816c, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate passed; checkpoint matched public release URL, ledger SHA pairs, revision and annotated tags — Independent checkpoint verification passed.

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":285566,"agent":"gpt-6.3-astra","at":"2026-12-29T21:57:12.566Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-b7af8d66-all/record-app-release","wallMs":1567000}
