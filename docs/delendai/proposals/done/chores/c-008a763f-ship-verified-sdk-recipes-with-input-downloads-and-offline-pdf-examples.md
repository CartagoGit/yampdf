---
id: c-008a763f
title: "Ship verified SDK recipes with input downloads and offline PDF examples"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.6.0
createdAt: 2026-12-31T04:52:52.099Z
shipped-in:
  - "c93e4695d6d7e4362a7392b21be2bdbefc8aabd5"
---

# c-008a763f — Ship verified SDK recipes with input downloads and offline PDF examples

## goal

Ship the affected applications and MCP metadata with the numeric alpha release.

## why

The gallery supports eleven languages, independent verification and exact downloadable example inputs.

## non-goals

- Do not change lifecycle, hand-edit versions, deploy production or upload packages directly.

## slices

- global_gate: none

### S1 — Prepare and validate the numeric alpha release with the Release Engine
- **Status**: done
- **DependsOn**: [x-173ec97d, f-9f2b44c4, f-4c30a14e, x-ef6f2094, f-b5b32749, f-f544ee84, x-7f8512b0]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/external-mcp/CHANGELOG.md`, `new:docs/delendai/evidence/sdk-gallery-0.76.0.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`
- **Gate**: type
- **Decisions**: Generate twice and compare bytes. Require the exact component plan and compatibility gate before submission.
- acceptance:
  - "Run `bun run release:plan --json` and verify zero blockers and the exact changed components."
  - "Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing."
- shipped-in: `cca435fe909f`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at c93e4695d6d7, validate exit 0 and tests 151/151 claimed, no recorded run cited; acceptance 2/2: (1) Release plan passed with zero blockers and exact five app versions from Preview 0.11.22 through external MCP 0.1.11. (2) Second preparation remained byte-identical; compatibility passed 14 components and hosted bun run validate passed 151 tests. — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer16-evidence-c-008a763f.json, matching preparation checksums and verified GitHub gate 52906254166

## acceptance

- Run `bun run release:plan --json` and verify zero blockers and the exact changed components.
- Run `bun run release:compatibility --check` and `bun run validate` after verifying a second preparation changes nothing.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":139729,"agent":"gpt-6.3-astra","at":"2026-12-31T04:52:56.596Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-008a763f-all/catalog-release","wallMs":139729}
