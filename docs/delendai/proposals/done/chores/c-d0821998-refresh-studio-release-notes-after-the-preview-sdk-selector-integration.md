---
id: c-d0821998
title: "Refresh studio release notes after the Preview SDK selector integration"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-30
delendai-version: 0.5.0
createdAt: 2026-12-30T17:48:35.056Z
shipped-in:
  - "8a6c3b264827f64537c28c6659d4ea27ec7a0857"
---

# c-d0821998 — Refresh studio release notes after the Preview SDK selector integration

## goal

Recompute all application notes from the final source and verify the existing 0.69.0 alpha plan without changing registry receipts.

## why

Preview now uses licensed local artwork and improved accessibility across all SDK selectors, after the initial release draft.

## non-goals

- No manual package publication or lifecycle transition.

## slices

- global_gate: none

### S1 — Refresh studio release notes after the Preview SDK selector integration
- **Status**: done
- **DependsOn**: [c-04bd9c54, x-5ee20580, x-0878c5c9, x-f6f382d0, x-f5b12be7]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use Release Engine outputs and verify the exact version deltas and unchanged publication receipts. Certify the candidate before promotion.
- acceptance:
  - "Run `bun run validate` and verify a second Release Engine preparation produces no changes."
- shipped-in: `1505d1748992`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 8a6c3b264827, validate exit 0 and tests 1/1 claimed, no recorded run cited; acceptance 1/1: (1) Second preparation for 0.69.0 produced identical SHA 11cc5520f156 and zero changes, with validate PASS and hosted gate success on 8a6c3b264827 — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer19-evidence-c-d0821998.json, matching preparation checksums and verified GitHub gate 52806644991

## acceptance

- Run `bun run validate` and verify a second Release Engine preparation produces no changes.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":114579,"agent":"gpt-6.3-astra","at":"2026-12-30T17:48:39.373Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-d0821998-all/release-studio-notes","wallMs":114579}
