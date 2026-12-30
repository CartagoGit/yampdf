---
id: x-6c160f39
title: "Keep browser preferences out of external MCP release inputs"
kind: fix
status: done
type: proposal
track: release
date: 2026-12-29
delendai-version: 0.4.55
createdAt: 2026-12-29T20:47:14.295Z
shipped-in:
  - "703653576df2f62a301ebc0c9541032da562ac63"
---

# x-6c160f39 — Keep browser preferences out of external MCP release inputs

## goal

Version only consumers of shared theme and locale changes while retaining coverage for the MCP capability dependency graph.

## why

The first design plan marks the MCP server changed solely because a browser preference file shares its parent with the capability compiler.

## non-goals

- No changes to SDK functionality or release tags.

## slices

- global_gate: none

### S1 — Narrow MCP inputs and compare equivalent historic capabilities
- **Status**: done
- **Files**: `releases/components.json`, `tools/scripts/release/engine/planner.service.ts`, `tools/scripts/release/engine/tests/release_gates.spec.ts`, `tools/scripts/ci/certification.spec.ts`
- **Gate**: type
- **Decisions**: Declare exact capability dependencies, test their import closure and normalize only the legacy broad MCP capability path when comparing against the prior release.
- acceptance:
  - "Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/ci/certification.spec.ts` and check that MCP stays unchanged for the shared design revision."
- shipped-in: `703653576df2`
- review-state: done
- review-implementer: gpt-6.3-astra
- review-reviewer: gpt-6-luna
- review-log: approved by gpt-6-luna — verified at 703653576df2, validate exit 0 and tests 212/212 claimed, no recorded run cited; acceptance 1/1: (1) Exact acceptance command passed in independent G104 at HEAD 4634b6c4086c4898add5f67a0c45c4d52948948a: 212 passed, 0 failed, 1163 expect calls; bun run validate… — Independent G104 review; exact acceptance suite and validate pass. No finish or delivery executed.

## acceptance

- Run `bun test tools/scripts/release/engine/tests/release_gates.spec.ts tools/scripts/ci/certification.spec.ts` and check that MCP stays unchanged for the shared design revision.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":228020,"agent":"gpt-6.3-astra","at":"2026-12-29T20:47:25.980Z","generation":1,"models":[{"model":"gpt-6.3-astra","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.3-astra/x-6c160f39-all/mcp-release-inputs","wallMs":228020}
