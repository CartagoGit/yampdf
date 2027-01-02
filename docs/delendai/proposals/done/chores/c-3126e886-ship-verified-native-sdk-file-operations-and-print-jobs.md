---
id: c-3126e886
title: "Ship verified native SDK file operations and print jobs"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.1
createdAt: 2026-12-31T05:41:24.600Z
shipped-in:
  - "614daf7bf0e235fb972b1be244725a06ba4ddc84"
---

# c-3126e886 — Ship verified native SDK file operations and print jobs

## goal

Ship the affected applications and MCP metadata with the numeric alpha release.

## why

The SDK gallery now runs 116 programs with their matching results and setup instructions.

## non-goals

- Do not change lifecycle, hand-edit versions, deploy production or upload packages directly.

## slices

- global_gate: none

### S1 — Prepare and validate the numeric alpha release with the Release Engine
- **Status**: done
- **DependsOn**: [f-e36e2112]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `new:docs/delendai/evidence/sdk-gallery-0.77.0.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Generate twice and compare bytes. Require the exact component plan and compatibility gate before submission.
- acceptance:
  - "Run `bun run release:plan --json` and verify zero blockers and the exact changed components."
  - "Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing."
- shipped-in: `15060d2dc797`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 614daf7bf0e2, validate exit 0 and tests 151/151 claimed, no recorded run cited; acceptance 2/2: (1) Release plan passed with zero blockers and exact five app versions from Preview 0.11.23 through external MCP 0.1.12. (2) Second preparation remained byte-identical; compatibility passed 14 components and hosted bun run validate passed 151 tests. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer16-evidence-c-3126e886.json, matching preparation checksums and verified GitHub gate 52912202546

## acceptance

- Run `bun run release:plan --json` and verify zero blockers and the exact changed components.
- Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":142118,"agent":"gpt-6.3-astra","at":"2026-12-31T05:41:28.651Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-3126e886-all/operations-release","wallMs":142118}
