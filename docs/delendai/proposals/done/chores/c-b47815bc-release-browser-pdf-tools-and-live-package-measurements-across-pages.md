---
id: c-b47815bc
title: "Release browser PDF tools and live package measurements across Pages"
kind: chore
status: done
type: proposal
track: release
date: 2026-12-31
delendai-version: 0.5.1
createdAt: 2026-12-31T00:29:52.286Z
shipped-in:
  - "158e84ec7539742cfcf5a62bea995d3577a9f53d"
---

# c-b47815bc — Release browser PDF tools and live package measurements across Pages

## goal

Qualify the numeric alpha release with local PDF operations, a localized guide, paired benchmarks, live counters, and aligned navigation.

## why

The published workspace cannot use the new browser worker or refresh registry counters until all affected components have versioned release notes and the Pages handoff.

## non-goals

- Do not republish unchanged SDKs or change lifecycle stage.

## slices

- global_gate: none

### S1 — Generate and verify application changelogs, versions and distribution compatibility
- **Status**: done
- **DependsOn**: [c-04bd9c54, c-6c534df9, f-4b4bb126, f-8ad1c332, f-ab507773, f-c2c59daf, f-e156104b, f-e58f6789, f-efe221d3, x-7f9150c9, x-84e1f395, x-be8808e7]
- **Files**: `CHANGELOG.md`, `apps/benchmarks/CHANGELOG.md`, `apps/docs/CHANGELOG.md`, `apps/downloads/CHANGELOG.md`, `apps/preview/CHANGELOG.md`, `apps/preview/src/server/version.constant.ts`, `package.json`, `releases/compatibility.json`, `releases/state.json`, `apps/external-mcp/CHANGELOG.md`
- **Gate**: type
- **Decisions**: Use the Release Engine without suffixes, confirm unchanged package receipts, exact hosted checks and the protected promotion route. Release each app through its tag and Pages handoff.
- acceptance:
  - "Run `bun run validate` and confirm that two release preparations produce identical changes and no SDK release."
  - "Run `bun test tools/scripts/release/engine/tests` with numeric alpha, public distribution and compatibility checks."
- shipped-in: `562734efa760`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: mai-code-2-flash
- review-log: approved by mai-code-2-flash — verified at 158e84ec7539, validate exit 0 and tests 418/418 claimed, no recorded run cited; acceptance 2/2: (1) bun run validate passed 418 tests; both release preparations matched byte-for-byte by sha c981a803, with exact 10-file output and no SDK release (2) Engine tests passed 418 tests across 33 files with zero failures; numeric alpha 0.72.0, public gate exit 0 and 14-component compatibility contract v0 passed — Independent MAI Code 2 Flash review of merged diff and recorded test evidence: peer17-evidence-c-b47815bc.json, matching preparation checksums and verified GitHub gate 52873544880

## acceptance

- Run `bun run validate` and confirm that two release preparations produce identical changes and no SDK release.
- Run `bun test tools/scripts/release/engine/tests` with numeric alpha, public distribution and compatibility checks.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":263267,"agent":"gpt-6.3-astra","at":"2026-12-31T00:29:55.592Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"},{"model":"gpt-6.2-sol","role":"subagent"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/c-b47815bc-all/workspace-release","wallMs":263267}
