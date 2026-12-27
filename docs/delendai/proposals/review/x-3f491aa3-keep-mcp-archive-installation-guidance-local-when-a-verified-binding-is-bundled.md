---
id: x-3f491aa3
title: "Keep MCP archive installation guidance local when a verified binding is bundled"
kind: fix
status: review
type: proposal
track: general
date: 2026-12-27
delendai-version: 0.4.47
createdAt: 2026-12-27T13:17:03.815Z
---

# x-3f491aa3 — Keep MCP archive installation guidance local when a verified binding is bundled

## goal

Restore the nightly offline package smoke and make the archive guide match its selected installation source.

## why

Nightly run 52051433943 fails the extracted MCP archive smoke for .NET. The packaged capability catalog combines checked archive paths and a bundled worker with the public registry installation record, which conflicts with the offline archive instructions.

## non-goals

- Do not change publication receipts, public package metadata or archive verification.

## slices

- global_gate: none

### S1 — Project local installation for verified bundled SDKs
- **Status**: review
- **Files**: `apps/external-mcp/src/catalog.service.ts`, `apps/external-mcp/tests/mcp.spec.ts`
- **Gate**: none
- **Decisions**: none
- acceptance:
  - "Run `bun test apps/external-mcp/tests/mcp.spec.ts` with the native worker and show that verified bundled SDKs are local while missing or invalid archive files retain their ordinary installation metadata."
  - "Run `bun run smoke:mcp` to validate the extracted archive and disconnected examples."
- shipped-in: `fcdf47deb99c`
- ledger: {"activeMs":267956,"agent":"gpt-6.2-sol","at":"2026-12-27T13:24:10.956Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/x-3f491aa3-S1/offline-mcp-sdk-guidance","wallMs":267956}
- review-state: in_review
- review-implementer: gpt-6.2-sol
- criterion-evidence: 1 pass apps/external-mcp/tests/mcp.spec.ts @77e62a5

## acceptance

- Run `bun test apps/external-mcp/tests/mcp.spec.ts` with the native worker and show that verified bundled SDKs are local while missing or invalid archive files retain their ordinary installation metadata.
- Run `bun run smoke:mcp` to validate the extracted archive and disconnected examples.
