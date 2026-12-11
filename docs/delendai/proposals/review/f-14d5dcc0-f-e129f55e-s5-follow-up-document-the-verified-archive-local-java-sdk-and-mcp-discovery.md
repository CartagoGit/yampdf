---
id: f-14d5dcc0
title: "f-e129f55e S5 follow-up: Document the verified archive-local Java SDK and MCP discovery"
kind: feat
status: review
type: proposal
track: bindings
date: 2026-12-11
follows: f-e129f55e S5
---

# f-14d5dcc0 — f-e129f55e S5 follow-up: Document the verified archive-local Java SDK and MCP discovery

## goal

Deliver f-e129f55e S5, which was added while f-e129f55e was in review:

- The README entry links the included Java SDK and local MCP guide, and the support matrix distinguishes the Java compile target from the verified runtime.: S5 was added while f-e129f55e was in review
- Declared repository validation passes and links resolve; the external Java archive smoke is the named evidence for ordered merge and inspection.: S5 was added while f-e129f55e was in review

## why

A proposal in review never returns to work: f-e129f55e S5 is delegated here (follow-up), so the rest of f-e129f55e is judged as delivered and this work is queued in ready.

## non-goals

- Reopening f-e129f55e: the rest of it was reviewed and stays closed.
- Work beyond the criteria above.

## slices

- global_gate: none

### S1 — Document the verified archive-local Java SDK and MCP discovery
- **Status**: pending
- **Files**: `README.md`, `docs/planning/04-integrations.md`, `docs/planning/support-matrix.json`
- **Gate**: type
- **Decisions**: none
- acceptance:
  - "The README entry links the included Java SDK and local MCP guide, and the support matrix distinguishes the Java compile target from the verified runtime. — proven by a spec `delendai work deliver` runs"
  - "Declared repository validation passes and links resolve; the external Java archive smoke is the named evidence for ordered merge and inspection. — proven by a spec `delendai work deliver` runs"
- ledger: {"activeMs":29951,"agent":"gpt-6.2-sol","at":"2026-12-11T15:02:29.951Z","generation":1,"models":[{"model":"gpt-6-luna","role":"primary"}],"outcome":"accepted","phase":"implement","unit":"wip/implement/gpt-6.2-sol/f-14d5dcc0-S1/document-verified-java-and-local-mcp","wallMs":29951}
- shipped-in: `21d7600e3897`

## acceptance

- The README entry links the included Java SDK and local MCP guide, and the support matrix distinguishes the Java compile target from the verified runtime.
- Declared repository validation passes and links resolve; the external Java archive smoke is the named evidence for ordered merge and inspection.
