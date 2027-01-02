---
id: x-7300db3b
title: "Restore evidence-backed SDK setup in the MCP catalog and archives"
kind: fix
status: done
type: proposal
track: bindings
date: 2026-12-16
delendai-version: 0.4.27
createdAt: 2026-12-16T04:24:49.296Z
shipped-in:
  - "fc26a8bfe0cc8f49beb5769b3077b3c07f3a7b5d"
---

# x-7300db3b — Restore evidence-backed SDK setup in the MCP catalog and archives

## goal

Give agents usable setup guidance when reading YamPdf SDK resources from a repository or an extracted package.

## why

After the shared installation catalog replaced speculative package instructions, the MCP projections still compiled bare SDK descriptors. The hosted MCP acceptance and an independent local run expose empty setup for Go, .NET and Java; the archive consumer also expects a truthful local installation route.

## non-goals

- Change the MCP protocol, add new transports, publish an SDK, or change Preview and Docs presentation.
- Treat an uncataloged local archive as registry publication or recommend fetching unavailable packages.

## slices

- global_gate: none

### S1 — Apply the common SDK installation projection with distinct archive-local prerequisites
- **Status**: done
- **Files**: `apps/external-mcp/src/catalog.service.ts`, `apps/external-mcp/tests/archive-smoke.helper.ts`, `apps/external-mcp/tests/mcp.spec.ts`, `tools/scripts/package/build-package.script.ts`
- **Gate**: type
- **Decisions**: Compile installed and packaged catalogs through the existing shared evidence resolver. Preserve resource URIs and setup arrays, with the same setup on the descriptor and its example. Describe local archive paths only when their required packaged files are present, including Java dependencies. An incomplete optional SDK falls back to general truthful guidance. Keep worker verification and the distinction between browser-requiring HTML and browser-free PDF examples. Use the existing worker and standard stdio MCP client for regression evidence.
- acceptance:
  - "Run `bun test apps/external-mcp/tests/ --timeout 60000` with the verified native worker. Check exact shared installation evidence and consistent setup in standalone resources, archive-only setup when the matching local Go, .NET and Java files are present, clean fallback if incomplete and unchanged worker/stdin behavior."
  - "Run `bun run typecheck` and `bun run validate`. Exercise the packaged MCP consumer with the existing archive smoke path or verify the compiled archive entrypoint in the stdio regression using only local resources and no registry publication."
- ledger: {"activeMs":96798,"agent":"gpt-6-luna","at":"2026-12-16T04:30:05.798Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6-luna/x-7300db3b-S1/restore-evidence-backed-sdk-setup-in-the-mcp","wallMs":96798}
- shipped-in: `80bddb7d4de5`
- review-state: done
- review-implementer: gpt-6-luna
- review-reviewer: gpt-5.6-luna
- review-log: approved by gpt-5.6-luna — verified at fc26a8bfe0cc, validate exit 0 and tests 4/4 claimed, no recorded run cited; acceptance 2/2: (1) Independent run with verified archive worker passed 4/4 tests and 106 expectations; shared descriptors, archive paths, fallback and stdin bound all passed. Own… (2) Independent typecheck and validate passed; stdio regression exercised local packaged worker only. Retained owner archive smoke passed with sha256 OK and no net… — Genuine independent Luna review of exact canonical delivery fc26a8bfe0cc8f49beb5769b3077b3c07f3a7b5d. Focused MCP suite 4/4, typecheck/validate PASS, local archive worker used; owner package evidence kept distinct. No production or registry action.

## acceptance

- Run `bun test apps/external-mcp/tests/ --timeout 60000` with the verified native worker. Check exact shared installation evidence and consistent setup in standalone resources, archive-only setup when the matching local Go, .NET and Java files are present, clean fallback if incomplete and unchanged worker/stdin behavior.
- Run `bun run typecheck` and `bun run validate`. Exercise the packaged MCP consumer with the existing archive smoke path or verify the compiled archive entrypoint in the stdio regression using only local resources and no registry publication.

## Ledger

Contributions to the proposal as a whole, one record per line.
- ledger: {"agent":"gpt-6.2-sol","at":"2026-12-16T04:24:52.421Z","generation":1,"models":[{"model":"gpt-6.2-sol","role":"primary"}],"phase":"create","unit":"wip/create/gpt-6.2-sol/x-7300db3b-all/work"}
