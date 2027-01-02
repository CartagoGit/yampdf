---
id: c-d0c1f82b
title: "Record the certified browser Preview release and hand off its Pages build"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T23:30:40.785Z
shipped-in:
  - "5e13c66d1768"
---

# c-d0c1f82b — Record the certified browser Preview release and hand off its Pages build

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
- **Files**: `releases/state.json`, `new:docs/delendai/evidence/git-release-0.62.0.md`
- **Gate**: type
- **Decisions**: Read the tagged commit twice through the engine and check retained SDK receipts before enabling Pages.
- acceptance:
  - "Run `bun run validate` and verify idempotent application release recording against public GitHub Releases."
- shipped-in: `5e13c66d1768`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-sol
- review-log: approved by gpt-6-sol — verified at 5e13c66d1768, validate exit 0 and tests 34/34 claimed, no recorded run cited; acceptance 1/1: (1) bun run validate and typecheck passed in complete review unit; retained review-app-tags-final.json shows apprecord-1 and apprecord-2 SHA-256 both 1b11eacc, exa… — Application release notes and SDK receipt preservation inspected. This review verifies release handoff evidence, not live Pages deployment; no external write.

## acceptance

- Run `bun run validate` and verify idempotent application release recording against public GitHub Releases.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":123000,"agent":"gpt-6.3-astra","at":"2026-12-29T23:30:46.472Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-d0c1f82b-all/record-browser-release","wallMs":123000}
