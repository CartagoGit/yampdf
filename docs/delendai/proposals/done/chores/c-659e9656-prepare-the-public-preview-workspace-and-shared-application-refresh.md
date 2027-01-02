---
id: c-659e9656
title: "Prepare the public Preview workspace and shared application refresh"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.4.55
createdAt: 2026-12-30T10:40:52.309Z
shipped-in:
  - "4359f6a446f59b1cc17c8215199bec2c36ae5383"
---

# c-659e9656 — Prepare the public Preview workspace and shared application refresh

## goal

Ship a numeric alpha minor with unchanged SDK receipts.

## why

Open the interactive browser editor directly and ship a compact consistent footer with motion and readable code.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Generate and verify component changelogs, manifests and compatibility ledger
- **Status**: done
- **DependsOn**: [c-a6ac5e3e, c-b23f099e, c-a3488dcf, x-d7a659ae, x-1885165a]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `e512e9bd5e7a`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 4359f6a446f5, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Validated bun run validate PASS; preparation for 0.66.0 made 4 changes, while repeated preparation is dryRun false, changes empty, and advances 0.65.1 to 0.66.… — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer21-evidence-c-659e9656.json and peer21-result.log, verified GitHub gate 52733224742

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":55000,"agent":"gpt-6.3-astra","at":"2026-12-30T10:40:59.750Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-659e9656-all/prepare-studio","wallMs":55000}
