---
id: c-3a7c0842
title: "Prepare the independent Preview route and Rust browser inspection release"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T11:43:35.320Z
shipped-in:
  - "3a378e65ad242180387aafb8e1087245348c9b74"
---

# c-3a7c0842 — Prepare the independent Preview route and Rust browser inspection release

## goal

Ship a numeric alpha minor with unchanged SDK receipts.

## why

Ship the browser editor independently of SDK samples and inspect local PDFs using the Rust adapter.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: done
- **DependsOn**: [c-a6ac5e3e, c-b23f099e, c-a3488dcf, x-d7a659ae, x-1885165a, f-9ec4effc, f-0b044d36, c-659e9656]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `fc6a0a12b016`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 3a378e65ad24, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Validated bun run validate PASS; preparation for 0.67.0 made 4 changes, while retry is dryRun false, changes empty, and advances 0.66.0 to 0.67.0 alpha. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer21-evidence-c-3a7c0842.json and peer21-result.log, verified GitHub gate 52749421650

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":70000,"agent":"gpt-6.3-astra","at":"2026-12-30T11:43:43.043Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-3a7c0842-all/prepare-inspection","wallMs":70000}
