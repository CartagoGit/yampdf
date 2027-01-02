---
id: x-743ab859
title: "Keep MCP installation evidence independent of execution examples"
kind: fix
status: done
type: proposal
track: quality
date: 2026-12-21
delendai-version: 0.4.36
createdAt: 2026-12-21T01:06:09.574Z
shipped-in:
  - "f3703e7c421d41a92cbf926f604f3d2717a34ad6"
---

# x-743ab859 — Keep MCP installation evidence independent of execution examples

## goal

Correct stale MCP integration assertions that rejected independently verified public SDK installation commands.

## why

Hosted MCP certification failed after verified Go and NuGet publications because two integration assertions conflated code-example-only capabilities with absent public registry installation. The existing catalog derives exact installation from the shared registry projection and keeps example execution prerequisites separate.

## non-goals

- No new SDK execution, changes to registry admission, weakening archive checksum checks, or invented installation commands.

## slices

- global_gate: none

### S1 — Verify both public installation and local example guidance in MCP integration tests
- **Status**: done
- **Files**: `apps/external-mcp/tests/mcp.spec.ts`
- **Gate**: type
- **Decisions**: Verify MCP guide installation against the shared distribution for every example-only SDK, including bundled and damaged archive variants. Require exact public command when verified, and absence of commands for sources/local/unpublished packages. Retain all example setup and native capability assertions.
- acceptance:
  - "Run `bun test apps/external-mcp/tests/mcp.spec.ts --timeout 60000` against the native worker and retain both archive integrity and code example assertions."
  - "Run `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts`, `bun run typecheck` and `bun run validate`. No hardcoded published version or registry status."
- shipped-in: `dd0258b94ff5`
- review-state: done
- review-implementer: gpt-6.2-sol
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at f3703e7c421d, validate exit 0 and tests 38/38 claimed, no recorded run cited; acceptance 2/2: (1) PASS: MCP suite 5/5; docs suites 33/33. (2) PASS: docs suites 33/33; typecheck and validate exited 0.

## acceptance

- Run `bun test apps/external-mcp/tests/mcp.spec.ts --timeout 60000` against the native worker and retain both archive integrity and code example assertions.
- Run `bun test apps/docs/tests/distribution.spec.ts apps/docs/tests/site-build.spec.ts`, `bun run typecheck` and `bun run validate`. No hardcoded published version or registry status.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"activeMs":69652,"agent":"gpt-6.2-sol","at":"2026-12-21T01:06:15.343Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"create","unit":"wip/create/gpt-6.2-sol/x-743ab859-all/mcp-registry-projection","wallMs":69652}
